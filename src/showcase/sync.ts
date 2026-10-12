// Loads the signed-in rider's garage, highlights, photos and visibility into the store, and moves anything that
// was only stored on this device (from before these moved to the backend) into the account.
import { useStore, type ProfileData } from '../store'
import * as api from './api'
import { toJpeg } from './image'
import { isDeviceGarage, isDevicePhoto, isUuid } from './map'

const strictness: Record<ProfileData['visibility'], number> = { public: 0, followers: 1, private: 2 }
const st = () => useStore.getState()

export async function loadMyShowcase() {
  const userId = st().userId
  if (!userId) return
  try {
    let visibility = await api.fetchVisibility(userId)
    const firstSync = !st().showcaseSynced
    // The setting used to live on this device. Never loosen it: keep the device's choice if it was stricter.
    if (firstSync && strictness[st().profile.visibility] > strictness[visibility]) {
      await api.setVisibility(userId, st().profile.visibility)
      visibility = st().profile.visibility
    }
    const moved = await uploadDeviceData(userId, firstSync)
    if (moved) st().say(`Moved ${moved} item${moved === 1 ? '' : 's'} from this device to your profile (garage, highlights, photos)`)
    const server = await api.fetchShowcase(userId)
    if (st().userId !== userId) return
    // Anything that couldn't be uploaded stays visible here and is retried next time.
    st().setShowcase({
      garage: [...server.garage, ...st().garage.filter(isDeviceGarage)],
      photos: [...st().profile.photos.filter(isDevicePhoto), ...server.photos],
      highlights: server.highlights,
      visibility,
      showcaseSynced: true,
    })
  } catch {
    /* keep the cached copy; the next sign-in or app start retries */
  }
}

/** Uploads device-only items one by one, removing each from the device once it's saved. */
async function uploadDeviceData(userId: string, withHighlights: boolean): Promise<number> {
  const rideIds = st().rides.map((r) => r.id).filter(isUuid)
  let n = 0
  for (const g of st().garage.filter(isDeviceGarage)) {
    try {
      await api.addBike(g)
      st().setShowcase({ garage: st().garage.filter((x) => x.id !== g.id) })
      n++
    } catch { /* retried next time */ }
  }
  for (const p of st().profile.photos.filter(isDevicePhoto)) {
    try {
      await api.uploadPhoto(userId, await toJpeg(p.src), p.caption)
      st().setShowcase({ photos: st().profile.photos.filter((x) => x.id !== p.id) })
      n++
    } catch { /* retried next time */ }
  }
  // Highlights have no device id, so they are only moved on this device's first sync.
  if (withHighlights) {
    for (const h of st().profile.highlights) {
      try {
        await api.saveHighlight(userId, h, rideIds)
        n++
      } catch { /* an invalid old highlight is dropped */ }
    }
  }
  return n
}
