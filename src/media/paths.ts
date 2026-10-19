// Pure helpers for rider photos: no browser APIs, no Supabase import, so tests and the community feed mapper can use them.

/** Both buckets are private: photos are shown through short-lived signed links (see upload.ts `signPhotos`).
 *  post-images: readable by riders who can see a post that uses the photo.
 *  ride-photos: garage and profile photos, readable per the owner's profile visibility. */
export type PhotoBucket = 'post-images' | 'ride-photos'

/** Largest side of an uploaded photo, in pixels. Big enough for a full-width phone screen, small enough to load fast. */
export const PHOTO_MAX_SIDE = 1600
/** Server limit is 2 MB (bucket file_size_limit); stay under it with room to spare. */
export const PHOTO_MAX_BYTES = 1_500_000
/** Biggest original file we try to read on the device before shrinking it. */
export const PHOTO_MAX_INPUT_BYTES = 25 * 1024 * 1024
export const POST_PHOTO_LIMIT = 4
/** Photos per garage bike; mirrors the garage_bikes.photo_paths check. */
export const BIKE_PHOTO_LIMIT = 6

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

/** Object path inside a bucket: always the uploader's own folder, a random name, JPEG. Mirrors valid_media_paths() and the storage policies. */
export const photoPath = (userId: string, id: string) => `${userId}/${id}.jpg`
export const isPhotoPath = (p: unknown, userId?: string): p is string =>
  typeof p === 'string' && new RegExp(`^${userId ?? UUID}/${UUID}\\.jpg$`).test(p)

/** Scales (w, h) down to fit within max on both sides, keeping the aspect ratio. Never scales up. */
export function fitWithin(w: number, h: number, max: number) {
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 }
  if (w <= max && h <= max) return { w: Math.round(w), h: Math.round(h) }
  const s = max / Math.max(w, h)
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) }
}

/** Returns a rider-facing reason the file can't be used as a photo, or null if it's fine to try. */
export function checkPhotoFile(f: { type: string; size: number }): string | null {
  if (f.type && !/^image\//.test(f.type)) return 'That file isn’t a photo.'
  if (/^image\/(gif|svg\+xml)$/.test(f.type)) return 'Use a JPEG, PNG, WebP or HEIC photo.'
  if (f.size > PHOTO_MAX_INPUT_BYTES) return 'That photo is larger than 25 MB.'
  if (f.size === 0) return 'That photo is empty.'
  return null
}

/** Clean list of photo paths from a database row (ignores anything malformed). */
export const toPhotoPaths = (v: unknown): string[] => (Array.isArray(v) ? v.filter((p) => isPhotoPath(p)) : [])

/** How long a signed photo link works. Cached posts and garages keep their links this long; a reload signs new ones. */
export const SIGNED_URL_TTL_S = 6 * 60 * 60

/** What to tell the rider when Storage refuses an upload. Storage gives a reason, so say it rather than blaming the
 *  connection; `fallback` covers everything else (friendlyError already handles network and permission errors). */
export function uploadErrorMessage(message: string, fallback: string) {
  if (/maximum allowed size|too large|413/i.test(message)) return 'That photo is too large to upload.'
  if (/bucket not found/i.test(message)) return 'Photo storage isn’t set up on the server yet, so photos can’t be uploaded right now.'
  if (/mime type/i.test(message)) return 'The server didn’t accept this photo’s format. Try a different photo.'
  if (/jwt|exp"? claim/i.test(message)) return 'Your sign-in has expired. Sign in again to upload photos.'
  if (/row-level security|permission denied|unauthori[sz]ed/i.test(message)) return 'The server refused the photo upload (photo storage permissions). The BikerSpot team needs to run the garage photo repair.'
  return fallback
}
