// Garage, highlights and photos backend calls. Row level security and Storage policies
// (supabase/migrations/*_garage_photos.sql) decide who can see them, based on the owner's profile visibility.
import { friendlyError, supabase } from '../backend/supabase'
import type { GarageEntry, Highlight, ProfileData } from '../store'
import { removePhotos, signPhotos as signLinks, uploadPhoto as uploadFile } from '../media/upload'
import { GARAGE_SELECT, HIGHLIGHT_SELECT, PHOTO_BUCKET, PHOTO_SELECT, garageRow, highlightRow, photoPath, toGarage, toHighlight, type Photo } from './map'

type Err = { message?: string; code?: string } | null
const fail = (e: Err, fallback: string): never => {
  throw new Error(e && 'code' in e && e.code === 'P0001' && e.message ? e.message : friendlyError(e ?? {}, fallback))
}

export interface Showcase { garage: GarageEntry[]; highlights: Highlight[]; photos: Photo[] }

/** What the signed-in rider may see of this rider's garage, highlights and photos (everything, for yourself). */
export async function fetchShowcase(userId: string): Promise<Showcase> {
  const [g, h, p] = await Promise.all([
    supabase.from('garage_bikes').select(GARAGE_SELECT).eq('user_id', userId).order('created_at'),
    supabase.from('ride_highlights').select(HIGHLIGHT_SELECT).eq('user_id', userId),
    supabase.from('ride_photos').select(PHOTO_SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(60),
  ])
  if (g.error) fail(g.error, 'Couldn’t load the garage.')
  if (h.error) fail(h.error, 'Couldn’t load ride highlights.')
  if (p.error) fail(p.error, 'Couldn’t load photos.')
  return {
    garage: await signGarage((g.data ?? []).map((r) => toGarage(r as Record<string, unknown>))),
    highlights: (h.data ?? []).map((r) => toHighlight(r as Record<string, unknown>)),
    photos: await signPhotos((p.data ?? []) as { id: string; path: string; caption: string }[]),
  }
}

/** Photo files are private; signed links work for an hour. */
async function signPhotos(rows: { id: string; path: string; caption: string }[]): Promise<Photo[]> {
  if (!rows.length) return []
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(rows.map((r) => r.path), 3600)
  if (error) fail(error as Err, 'Couldn’t load photos.')
  const url = new Map((data ?? []).map((d) => [d.path, d.signedUrl]))
  return rows.filter((r) => url.get(r.path)).map((r) => ({ id: r.id, path: r.path, caption: r.caption || undefined, src: url.get(r.path)! }))
}

/** Bike photos live in the same private bucket as ride photos, so they follow the owner's profile visibility. */
async function signGarage(list: GarageEntry[]): Promise<GarageEntry[]> {
  const urls = await signLinks(PHOTO_BUCKET, list.flatMap((g) => (g.photoPath ? [g.photoPath] : [])))
  return list.map((g) => (g.photoPath ? { ...g, photoSrc: urls.get(g.photoPath) } : g))
}

/** Adds a bike. A prepared JPEG, if given, is uploaded first and removed again if saving the bike fails. */
export async function addBike(g: Omit<GarageEntry, 'id'>, photo?: Blob): Promise<GarageEntry> {
  const path = photo ? await uploadFile(PHOTO_BUCKET, photo) : null
  const { data, error } = await supabase.from('garage_bikes').insert({ ...garageRow(g), photo_path: path }).select(GARAGE_SELECT).single()
  if (error || !data) {
    if (path) await removePhotos(PHOTO_BUCKET, [path])
    fail(error, 'Couldn’t add the bike.')
  }
  return (await signGarage([toGarage(data as Record<string, unknown>)]))[0]
}

/** Sets, replaces or (with null) removes a bike's photo. The old file is deleted only after the row is saved. */
export async function setBikePhoto(bike: GarageEntry, photo: Blob | null): Promise<GarageEntry> {
  const path = photo ? await uploadFile(PHOTO_BUCKET, photo) : null
  const { data, error } = await supabase.from('garage_bikes').update({ photo_path: path }).eq('id', bike.id).select(GARAGE_SELECT)
  if (error || !data?.length) {
    if (path) await removePhotos(PHOTO_BUCKET, [path])
    fail(error, 'Couldn’t save the photo.')
  }
  if (bike.photoPath) await removePhotos(PHOTO_BUCKET, [bike.photoPath])
  return (await signGarage([toGarage(data![0] as Record<string, unknown>)]))[0]
}

export async function removeBike(bike: Pick<GarageEntry, 'id' | 'photoPath'>) {
  const { error } = await supabase.from('garage_bikes').delete().eq('id', bike.id)
  if (error) fail(error, 'Couldn’t remove the bike.')
  if (bike.photoPath) await removePhotos(PHOTO_BUCKET, [bike.photoPath])
}

/** One highlight per kind: updates it if it exists, otherwise adds it. */
export async function saveHighlight(userId: string, h: Highlight, myRideIds: string[]): Promise<Highlight> {
  const { kind, ...fields } = highlightRow(h, myRideIds)
  const up = await supabase.from('ride_highlights').update({ ...fields, updated_at: new Date().toISOString() }).eq('user_id', userId).eq('kind', kind).select(HIGHLIGHT_SELECT)
  if (up.error) fail(up.error, 'Couldn’t save the highlight.')
  if (up.data?.length) return toHighlight(up.data[0] as Record<string, unknown>)
  const { data, error } = await supabase.from('ride_highlights').insert({ kind, ...fields }).select(HIGHLIGHT_SELECT).single()
  if (error || !data) fail(error, 'Couldn’t save the highlight.')
  return toHighlight(data as Record<string, unknown>)
}

export async function removeHighlight(userId: string, kind: Highlight['kind']) {
  const { error } = await supabase.from('ride_highlights').delete().eq('user_id', userId).eq('kind', kind)
  if (error) fail(error, 'Couldn’t remove the highlight.')
}

export async function uploadPhoto(userId: string, jpeg: Blob, caption = ''): Promise<Photo> {
  const path = photoPath(userId, crypto.randomUUID())
  const up = await supabase.storage.from(PHOTO_BUCKET).upload(path, jpeg, { contentType: 'image/jpeg', upsert: false })
  if (up.error) fail(up.error as Err, 'Couldn’t upload the photo.')
  const { data, error } = await supabase.from('ride_photos').insert({ path, caption: caption.slice(0, 140) }).select(PHOTO_SELECT).single()
  if (error || !data) {
    await supabase.storage.from(PHOTO_BUCKET).remove([path])
    fail(error, 'Couldn’t save the photo.')
  }
  const [photo] = await signPhotos([data as { id: string; path: string; caption: string }])
  return photo ?? { id: String(data!.id), path, src: URL.createObjectURL(jpeg) }
}

export async function removePhoto(p: Photo) {
  const { error } = await supabase.from('ride_photos').delete().eq('id', p.id)
  if (error) fail(error, 'Couldn’t delete the photo.')
  if (p.path) await supabase.storage.from(PHOTO_BUCKET).remove([p.path])
}

export async function fetchVisibility(userId: string): Promise<ProfileData['visibility']> {
  const { data, error } = await supabase.from('profiles').select('profile_visibility').eq('id', userId).single()
  if (error || !data) fail(error, 'Couldn’t load your privacy setting.')
  return (data as { profile_visibility: ProfileData['visibility'] }).profile_visibility
}

export async function setVisibility(userId: string, v: ProfileData['visibility']) {
  const { error } = await supabase.from('profiles').update({ profile_visibility: v }).eq('id', userId)
  if (error) fail(error, 'Couldn’t change who can see your profile.')
}
