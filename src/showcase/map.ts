// Garage, ride highlights and ride photos: row mapping and checks that mirror the database rules in
// supabase/migrations/*_garage_photos.sql. Pure: no I/O.
import type { GarageEntry, Highlight } from '../store.ts'
import { isPhotoPath } from '../media/paths.ts'

type Row = Record<string, unknown>
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (id: string | undefined) => !!id && UUID.test(id)

export const GARAGE_SELECT = 'id, bike_id, status, year, nickname, mods, photo_path'
export const HIGHLIGHT_SELECT = 'kind, title, description, location, ride_id'
export const PHOTO_SELECT = 'id, path, caption, created_at'
export const PHOTO_BUCKET = 'ride-photos'
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024

export interface Photo { id: string; src: string; caption?: string; path?: string }

export function toGarage(r: Row): GarageEntry {
  return {
    id: String(r.id), bikeId: String(r.bike_id), status: r.status as GarageEntry['status'],
    year: typeof r.year === 'number' ? r.year : undefined, nickname: (r.nickname as string) || undefined, mods: (r.mods as string) || undefined,
    ...(isPhotoPath(r.photo_path) && { photoPath: r.photo_path }),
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
