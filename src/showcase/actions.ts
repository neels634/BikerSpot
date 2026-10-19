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

/** `photos` are already prepared JPEGs (see media/image.ts), so the form can preview exactly what is uploaded. */
export const addBike = (g: Omit<GarageEntry, 'id'>, photos: Blob[] = []) =>
  run(async () => { const saved = await api.addBike(g, photos); st().setShowcase({ garage: [...st().garage, saved] }) }, 'Added to garage')

export const removeBike = (id: string) =>
  run(async () => {
    const bike = st().garage.find((g) => g.id === id)
    await api.removeBike(bike ?? { id })
    st().setShowcase({ garage: st().garage.filter((g) => g.id !== id) })
  }, 'Removed from garage')

/** Saves a bike photo change made through `fn` and puts the updated bike in the store. */
const changeBike = (id: string, fn: (bike: GarageEntry) => Promise<GarageEntry>, ok: string) =>
  run(async () => {
    const bike = st().garage.find((g) => g.id === id)
    if (!bike) throw new Error('That bike is no longer in your garage.')
    const saved = await fn(bike)
    st().setShowcase({ garage: st().garage.map((g) => (g.id === id ? saved : g)) })
  }, ok)

/** Takes any picked images (camera or gallery), prepares them and adds them to the bike. */
export const addBikePhotos = (id: string, picked: Blob[]) =>
  changeBike(id, async (bike) => api.addBikePhotos(bike, await Promise.all(picked.map((b) => toJpeg(b)))), picked.length === 1 ? 'Photo added' : `${picked.length} photos added`)

export const removeBikePhoto = (id: string, path: string) => changeBike(id, (bike) => api.removeBikePhoto(bike, path), 'Photo deleted')

export const makeBikeCover = (id: string, path: string) => changeBike(id, (bike) => api.makeBikeCover(bike, path), 'Cover photo changed')

export const saveHighlight = (h: Highlight) =>
  run(async (userId) => {
    const saved = await api.saveHighlight(userId, h, myRideIds())
    st().setShowcase({ highlights: [...st().profile.highlights.filter((x) => x.kind !== h.kind), saved] })
  }, 'Highlight saved')

export const removeHighlight = (kind: Highlight['kind']) =>
  run(async (userId) => { await api.removeHighlight(userId, kind); st().setShowcase({ highlights: st().profile.highlights.filter((x) => x.kind !== kind) }) })

export const addPhoto = (file: Blob) =>
  run(async (userId) => { const p = await api.uploadPhoto(userId, await toJpeg(file)); st().setShowcase({ photos: [p, ...st().profile.photos] }) }, 'Photo added')

export const removePhoto = (id: string) =>
  run(async () => {
    const p = st().profile.photos.find((x) => x.id === id)
    if (p) await api.removePhoto(p)
    st().setShowcase({ photos: st().profile.photos.filter((x) => x.id !== id) })
  }, 'Photo deleted')

export const setVisibility = (v: ProfileData['visibility']) =>
  run(async (userId) => { await api.setVisibility(userId, v); st().setShowcase({ visibility: v }) }, 'Profile visibility saved')
