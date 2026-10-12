// Security tests for post photos (private post-images bucket) and garage bike photos (ride-photos bucket), run
// against a real Supabase API (local stack). Never run against production: it creates riders and files.
//   SUPABASE_URL=http://localhost:54321 SUPABASE_ANON_KEY=... node --test supabase/tests/media.test.ts
import { before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const URL = process.env.SUPABASE_URL ?? ''
const KEY = process.env.SUPABASE_ANON_KEY ?? ''
if (!URL || !KEY) throw new Error('Set SUPABASE_URL and SUPABASE_ANON_KEY (local stack only).')
if (/supabase\.co/.test(URL)) throw new Error('Refusing to run against a hosted project.')

// Smallest valid JPEG (1x1 px).
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z',
  'base64',
)
type Rider = { c: SupabaseClient; id: string }

async function rider(tag: string): Promise<Rider> {
  const c = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const n = `${tag}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`.slice(0, 20)
  const { data, error } = await c.auth.signUp({ email: `${n}@example.com`, password: 'media-test-123', options: { data: { username: n, display_name: tag } } })
  if (error || !data.user) throw error ?? new Error('sign-up failed')
  return { c, id: data.user.id }
}
const path = (uid: string) => `${uid}/${randomUUID()}.jpg`
const upload = (r: Rider, bucket: string, p: string) => r.c.storage.from(bucket).upload(p, JPEG, { contentType: 'image/jpeg' })
const canOpen = async (r: Rider, bucket: string, p: string) => {
  const s = await r.c.storage.from(bucket).createSignedUrl(p, 60)
  if (s.error || !s.data) return false
  return (await fetch(s.data.signedUrl)).status === 200
}

describe('post photos', () => {
  let a: Rider, b: Rider
  before(async () => { a = await rider('pimg_a'); b = await rider('pimg_b') })

  it('keeps files private: no public link, and other riders cannot open a file no post uses', async () => {
    const p = path(a.id)
    assert.equal((await upload(a, 'post-images', p)).error, null)
    assert.notEqual((await fetch(a.c.storage.from('post-images').getPublicUrl(p).data.publicUrl)).status, 200, 'public URL must not work')
    assert.equal(await canOpen(a, 'post-images', p), true, 'author can open their own upload')
    assert.equal(await canOpen(b, 'post-images', p), false, 'nobody else can before it is posted')
  })

  it('lets riders open a photo once it is in a post they can see', async () => {
    const p = path(a.id)
    await upload(a, 'post-images', p)
    const r = await a.c.from('posts').insert({ content: '', type: 'text', images: [p] }).select('images').single()
    assert.equal(r.error, null, r.error?.message)
    assert.equal(await canOpen(b, 'post-images', p), true)
  })

  it('keeps photos in private community posts to members', async () => {
    const { data: priv } = await a.c.from('communities').insert({ name: `Photo Circle ${randomUUID().slice(0, 6)}`, visibility: 'private' }).select('id').single()
    const p = path(a.id)
    await upload(a, 'post-images', p)
    assert.equal((await a.c.from('posts').insert({ community_id: priv!.id, content: 'secret spot', images: [p] })).error, null)
    assert.equal(await canOpen(b, 'post-images', p), false, 'not a member')
    await b.c.from('community_members').insert({ community_id: priv!.id })
    assert.equal(await canOpen(b, 'post-images', p), false, 'pending is not enough')
    await a.c.from('community_members').update({ status: 'active' }).eq('community_id', priv!.id).eq('user_id', b.id)
    assert.equal(await canOpen(b, 'post-images', p), true, 'approved member')
  })

  it('refuses uploads into another folder, non-JPEGs, odd names and signed-out uploads', async () => {
    assert.notEqual((await upload(a, 'post-images', path(b.id))).error, null)
    assert.notEqual((await a.c.storage.from('post-images').upload(path(a.id), Buffer.from('nope'), { contentType: 'image/png' })).error, null)
    assert.notEqual((await upload(a, 'post-images', `${a.id}/holiday.jpg`)).error, null)
    const anon = createClient(URL, KEY, { auth: { persistSession: false } })
    assert.notEqual((await anon.storage.from('post-images').upload(path(a.id), JPEG, { contentType: 'image/jpeg' })).error, null)
  })

  it("does not let a rider delete someone else's photo", async () => {
    const p = path(a.id)
    await upload(a, 'post-images', p)
    await a.c.from('posts').insert({ content: 'mine', images: [p] })
    assert.equal((await b.c.storage.from('post-images').remove([p])).data?.length ?? 0, 0)
    assert.equal(await canOpen(a, 'post-images', p), true, 'still there')
    assert.equal((await a.c.storage.from('post-images').remove([p])).data?.length, 1)
  })

  it("rejects paths in another rider's folder, more than 4 photos, or an empty post", async () => {
    assert.notEqual((await a.c.from('posts').insert({ content: 'hi', images: [path(b.id)] })).error, null)
    assert.notEqual((await a.c.from('posts').insert({ content: 'hi', images: [1, 2, 3, 4, 5].map(() => path(a.id)) })).error, null)
    assert.notEqual((await a.c.from('posts').insert({ content: '  ', images: [] })).error, null)
    assert.notEqual((await a.c.from('posts').insert({ content: 'hi', images: [`${a.id}/x.png`] })).error, null)
  })
})

describe('garage bike photos', () => {
  let a: Rider, b: Rider
  before(async () => { a = await rider('gimg_a'); b = await rider('gimg_b') })

  it('stores up to 6 ordered photos on a bike, visible per the owner’s profile visibility', async () => {
    const ps = [path(a.id), path(a.id)]
    for (const p of ps) assert.equal((await upload(a, 'ride-photos', p)).error, null)
    const r = await a.c.from('garage_bikes').insert({ bike_id: 'himalayan-450', status: 'owned', photo_paths: ps }).select('id, photo_paths').single()
    assert.equal(r.error, null, r.error?.message)
    assert.deepEqual(r.data!.photo_paths, ps, 'order kept (first is the cover)')
    assert.equal(await canOpen(b, 'ride-photos', ps[1]), true, 'public profile')
    await a.c.from('profiles').update({ profile_visibility: 'private' }).eq('id', a.id)
    assert.equal(await canOpen(b, 'ride-photos', ps[1]), false, 'private profile')
    assert.equal((await b.c.from('garage_bikes').select('id').eq('user_id', a.id)).data?.length, 0)
    await a.c.from('profiles').update({ profile_visibility: 'public' }).eq('id', a.id)
  })

  it('rejects more than 6 photos, another rider’s files and changes to someone else’s bike', async () => {
    const seven = [1, 2, 3, 4, 5, 6, 7].map(() => path(a.id))
    assert.notEqual((await a.c.from('garage_bikes').insert({ bike_id: 'duke-390', status: 'owned', photo_paths: seven })).error, null)
    assert.notEqual((await a.c.from('garage_bikes').insert({ bike_id: 'duke-390', status: 'owned', photo_paths: [path(b.id)] })).error, null)
    const mine = await a.c.from('garage_bikes').insert({ bike_id: 'duke-390', status: 'owned' }).select('id').single()
    const upd = await b.c.from('garage_bikes').update({ photo_paths: [path(b.id)] }).eq('id', mine.data!.id).select('id')
    assert.equal(upd.data?.length ?? 0, 0)
    const ok = await a.c.from('garage_bikes').update({ photo_paths: seven.slice(0, 6) }).eq('id', mine.data!.id).select('photo_paths')
    assert.equal(ok.data?.[0]?.photo_paths.length, 6, ok.error?.message)
  })
})
