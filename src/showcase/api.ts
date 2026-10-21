// Garage, highlights and photos backend calls. Row level security and Storage policies
// (supabase/migrations/*_garage_photos.sql) decide who can see them, based on the owner's profile visibility.
import { friendlyError, supabase } from '../backend/supabase'
import type { GarageEntry, Highlight, ProfileData } from '../store'
import { removePhotos, signPhotos as signLinks, uploadPhoto as uploadFile, uploadPhotos as uploadFiles } from '../media/upload'
import { addBikePhotoPaths, bikePhotoPaths, makeCoverPath, removeBikePhotoPath, GARAGE_SELECT, HIGHLIGHT_SELECT, PHOTO_BUCKET, PHOTO_SELECT, garageRow, highlightRow, toGarage, toHighlight, type Photo } from './map'

type Err = { message?: string; code?: string } | null
const fail = (e: Err, fallback: string): never => {
  if (e && 'code' in e && e.code === 'P0001' && e.message) throw new Error(e.message)
  // A refused write here is a server set-up problem (missing grant or policy), not the rider's fault: say which step.
  if (e?.code === '42501' || /row-level security/i.test(e?.message ?? '')) {
    console.error('Garage save refused:', e?.code, e?.message)
    throw new Error(`${fallback} The server refused it (garage permissions). The BikerSpot team needs to run the garage photo repair.`)
  }
  throw new Error(friendlyError(e ?? {}, fallback))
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
  const urls = await signLinks(PHOTO_BUCKET, list.flatMap(bikePhotoPaths))
  return list.map((g) => (g.photos ? { ...g, photos: g.photos.map((p) => ({ path: p.path, src: urls.get(p.path) })) } : g))
}

/** Adds a bike. Prepared JPEGs, if given, are uploaded first and removed again if saving the bike fails. */
export async function addBike(g: Omit<GarageEntry, 'id'>, photos: Blob[] = []): Promise<GarageEntry> {
  const paths = addBikePhotoPaths([], photos.length ? await uploadFiles(PHOTO_BUCKET, photos) : [])
  const { data, error } = await supabase.from('garage_bikes').insert({ ...garageRow(g), photo_paths: paths }).select(GARAGE_SELECT).single()
  if (error || !data) {
    await removePhotos(PHOTO_BUCKET, paths)
    fail(error, 'Couldn’t add the bike.')
  }
  return (await signGarage([toGarage(data as Record<string, unknown>)]))[0]
}

/** Saves a bike's whole photo list (the database keeps it in order; the first is the cover). */
async function savePhotoList(bike: GarageEntry, paths: string[], fallback: string): Promise<GarageEntry> {
  const { data, error } = await supabase.from('garage_bikes').update({ photo_paths: paths }).eq('id', bike.id).select(GARAGE_SELECT)
  if (error || !data?.length) fail(error, fallback)
  return (await signGarage([toGarage(data![0] as Record<string, unknown>)]))[0]
}

/** Uploads prepared JPEGs and adds them after the bike's existing photos. Uploaded files are removed if saving fails. */
export async function addBikePhotos(bike: GarageEntry, photos: Blob[]): Promise<GarageEntry> {
  addBikePhotoPaths(bikePhotoPaths(bike), photos.map((_, i) => String(i))) // fail fast on the limit, before uploading
  const added = await uploadFiles(PHOTO_BUCKET, photos)
  try {
    return await savePhotoList(bike, addBikePhotoPaths(bikePhotoPaths(bike), added), 'Couldn’t save the photos.')
  } catch (e) {
    await removePhotos(PHOTO_BUCKET, added)
    throw e
  }
}

/** Removes one photo from the bike, then deletes its file. */
export async function removeBikePhoto(bike: GarageEntry, path: string): Promise<GarageEntry> {
  const saved = await savePhotoList(bike, removeBikePhotoPath(bikePhotoPaths(bike), path), 'Couldn’t delete the photo.')
  await removePhotos(PHOTO_BUCKET, [path])
  return saved
}

export const makeBikeCover = (bike: GarageEntry, path: string) =>
  savePhotoList(bike, makeCoverPath(bikePhotoPaths(bike), path), 'Couldn’t change the cover photo.')

export async function removeBike(bike: Pick<GarageEntry, 'id' | 'photos'>) {
  const { error } = await supabase.from('garage_bikes').delete().eq('id', bike.id)
  if (error) fail(error, 'Couldn’t remove the bike.')
  await removePhotos(PHOTO_BUCKET, (bike.photos ?? []).map((p) => p.path))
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

export async function uploadPhoto(jpeg: Blob, caption = ''): Promise<Photo> {
  const path = await uploadFile(PHOTO_BUCKET, jpeg)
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
