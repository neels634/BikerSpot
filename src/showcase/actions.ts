// What the profile screens call to change the garage, highlights, photos and visibility. Each one saves to the
// backend first, then updates the store's cache. Returns an error message, or null on success.
import { useStore, type GarageEntry, type Highlight, type ProfileData } from '../store'
import * as api from './api'
import { toJpeg } from './image'
import { isUuid } from './map'

const st = () => useStore.getState()
const run = async (fn: (userId: string) => Promise<void>, ok?: string): Promise<string | null> => {
  const userId = st().userId
  if (!userId) return 'You’re signed out. Sign in again.'
  try {
    await fn(userId)
    if (ok) st().say(ok)
    return null
  } catch (e) {
    return e instanceof Error ? e.message : 'Something went wrong. Try again.'
  }
}
const myRideIds = () => st().rides.map((r) => r.id).filter(isUuid)

export const addBike = (g: Omit<GarageEntry, 'id'>) =>
  run(async () => { const saved = await api.addBike(g); st().setShowcase({ garage: [...st().garage, saved] }) }, 'Added to garage')

export const removeBike = (id: string) =>
  run(async () => { await api.removeBike(id); st().setShowcase({ garage: st().garage.filter((g) => g.id !== id) }) }, 'Removed from garage')

export const saveHighlight = (h: Highlight) =>
  run(async (userId) => {
    const saved = await api.saveHighlight(userId, h, myRideIds())
    st().setShowcase({ highlights: [...st().profile.highlights.filter((x) => x.kind !== h.kind), saved] })
  }, 'Highlight saved')

export const removeHighlight = (kind: Highlight['kind']) =>
  run(async (userId) => { await api.removeHighlight(userId, kind); st().setShowcase({ highlights: st().profile.highlights.filter((x) => x.kind !== kind) }) })

export const addPhoto = (file: File) =>
  run(async (userId) => { const p = await api.uploadPhoto(userId, await toJpeg(file)); st().setShowcase({ photos: [p, ...st().profile.photos] }) }, 'Photo added')

export const removePhoto = (id: string) =>
  run(async () => {
    const p = st().profile.photos.find((x) => x.id === id)
    if (p) await api.removePhoto(p)
    st().setShowcase({ photos: st().profile.photos.filter((x) => x.id !== id) })
  }, 'Photo deleted')

export const setVisibility = (v: ProfileData['visibility']) =>
  run(async (userId) => { await api.setVisibility(userId, v); st().setShowcase({ visibility: v }) }, 'Profile visibility saved')
