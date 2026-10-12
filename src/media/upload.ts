// Upload, sign and delete rider photos in Supabase Storage. Storage policies only let riders write JPEGs into their
// own folder (this module always writes there) and decide who may read each file; reads go through signed links.
import { friendlyError, supabase } from '../backend/supabase'
import { type PhotoBucket, SIGNED_URL_TTL_S, photoPath } from './paths'

/** Signed links for the photos the signed-in rider is allowed to see, keyed by path. Paths they can't see, or a
 *  failed request, are simply missing from the map: callers show the rest. Never throws. */
export async function signPhotos(bucket: PhotoBucket, paths: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths)]
  if (!unique.length) return new Map()
  try {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(unique, SIGNED_URL_TTL_S)
    if (error || !data) return new Map()
    return new Map(data.flatMap((d) => (!d.error && d.signedUrl && d.path ? [[d.path, d.signedUrl] as [string, string]] : [])))
  } catch {
    return new Map()
  }
}

async function currentUserId() {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('Sign in again to upload photos.')
  return id
}

/** Uploads a prepared JPEG and returns its storage path. */
export async function uploadPhoto(bucket: PhotoBucket, jpeg: Blob): Promise<string> {
  const path = photoPath(await currentUserId(), crypto.randomUUID())
  const { error } = await supabase.storage.from(bucket).upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false })
  if (error) {
    if (/maximum allowed size|too large|413/i.test(error.message)) throw new Error('That photo is too large to upload.')
    throw new Error(friendlyError(error, 'Couldn’t upload the photo. Check your connection and try again.'))
  }
  return path
}

/** Uploads several photos; if any fails, removes the ones already uploaded and rethrows. */
export async function uploadPhotos(bucket: PhotoBucket, jpegs: Blob[]): Promise<string[]> {
  const done: string[] = []
  try {
    for (const j of jpegs) done.push(await uploadPhoto(bucket, j))
    return done
  } catch (e) {
    void removePhotos(bucket, done)
    throw e
  }
}

/** Best-effort delete of the rider's own photos (e.g. after deleting a post). Never throws. */
export async function removePhotos(bucket: PhotoBucket, paths: string[]) {
  if (!paths.length) return
  try {
    await supabase.storage.from(bucket).remove(paths)
  } catch {
    /* an orphaned file is private and only reachable by its random name; nothing else references it */
  }
}
