// Garage, ride highlights and ride photos: row mapping and checks that mirror the database rules in
// supabase/migrations/*_garage_photos.sql. Pure: no I/O.
import type { GarageEntry, Highlight } from '../store.ts'
import { BIKE_PHOTO_LIMIT, toPhotoPaths } from '../media/paths.ts'

type Row = Record<string, unknown>
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (id: string | undefined) => !!id && UUID.test(id)

export const GARAGE_SELECT = 'id, bike_id, status, year, nickname, mods, photo_paths'
export const HIGHLIGHT_SELECT = 'kind, title, description, location, ride_id'
export const PHOTO_SELECT = 'id, path, caption, created_at'
export const PHOTO_BUCKET = 'ride-photos'
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024

export interface Photo { id: string; src: string; caption?: string; path?: string }

export function toGarage(r: Row): GarageEntry {
  return {
    id: String(r.id), bikeId: String(r.bike_id), status: r.status as GarageEntry['status'],
    year: typeof r.year === 'number' ? r.year : undefined, nickname: (r.nickname as string) || undefined, mods: (r.mods as string) || undefined,
    ...(toPhotoPaths(r.photo_paths).length > 0 && { photos: toPhotoPaths(r.photo_paths).map((path) => ({ path })) }),
  }
}
export const garageRow = (g: Omit<GarageEntry, 'id'>) => ({
  bike_id: g.bikeId, status: g.status, year: g.year ?? null, nickname: (g.nickname ?? '').trim().slice(0, 40), mods: (g.mods ?? '').trim().slice(0, 300),
})

export function toHighlight(r: Row): Highlight {
  return {
    kind: r.kind as Highlight['kind'], title: String(r.title), description: String(r.description ?? ''),
    location: (r.location as string) || undefined, rideId: (r.ride_id as string) || undefined,
  }
}
/** Only rides already in the backend can be linked; anything else is dropped rather than rejected. */
export const highlightRow = (h: Highlight, myRideIds: string[]) => ({
  kind: h.kind, title: h.title.trim().slice(0, 80), description: h.description.trim().slice(0, 300), location: (h.location ?? '').trim().slice(0, 60),
  ride_id: h.rideId && isUuid(h.rideId) && myRideIds.includes(h.rideId) ? h.rideId : null,
})

/** `<rider id>/<random uuid>.jpg`: Storage only lets riders write inside their own folder. */
export const photoPath = (userId: string, id: string) => `${userId}/${id}.jpg`

/** Photos stored on the device before photos moved to the backend are data URLs. */
export const isDevicePhoto = (p: Photo) => !p.path && p.src.startsWith('data:image/')
export const isDeviceGarage = (g: GarageEntry) => !isUuid(g.id)

/* Garage bike photo lists. The database stores the whole ordered list (first = cover), so every change is computed
   here from the cached list and saved as one update. */
export const bikePhotoPaths = (g: GarageEntry) => (g.photos ?? []).map((p) => p.path)
export const photoRoom = (g: GarageEntry) => Math.max(0, BIKE_PHOTO_LIMIT - (g.photos?.length ?? 0))
export function addBikePhotoPaths(current: string[], added: string[]): string[] {
  const next = [...current, ...added.filter((p) => !current.includes(p))]
  if (next.length > BIKE_PHOTO_LIMIT) throw new Error(`A bike can have at most ${BIKE_PHOTO_LIMIT} photos.`)
  return next
}
export const removeBikePhotoPath = (current: string[], path: string) => current.filter((p) => p !== path)
/** Moves a photo to the front, which makes it the bike's cover. */
export const makeCoverPath = (current: string[], path: string) => (current.includes(path) ? [path, ...current.filter((p) => p !== path)] : current)
