// Security tests for the garage, ride highlights and ride photos (table rows and Storage files).
// Same setup as community.test.ts: SUPABASE_URL=... SUPABASE_ANON_KEY=... npm run test:db (never production).
import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_ANON_KEY
const run = `s${Date.now().toString(36)}`

async function rider(name: string) {
  const c = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signUp({ email: `${name}.${run}@example.com`, password: 'password-123', options: { data: { username: `${name}_${run}`.slice(0, 20), display_name: name } } })
  assert.equal(error, null, error?.message)
  assert.ok(data.session, 'sign-up must return a session (turn off email confirmation for tests)')
  return { c, id: data.user!.id }
}
type Rider = Awaited<ReturnType<typeof rider>>
// Smallest valid JPEG-ish payload: Storage checks the declared content type, not the bytes.
const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9])], { type: 'image/jpeg' })

describe('garage, highlights and photos', { skip: !url || !key ? 'set SUPABASE_URL and SUPABASE_ANON_KEY' : false }, () => {
  let ana: Rider, ben: Rider, cy: Rider
  let photoPath: string
  before(async () => {
    ;[ana, ben, cy] = await Promise.all(['gana', 'gben', 'gcyr'].map(rider))
    await ben.c.from('follows').insert({ followee_id: ana.id }) // Ben follows Ana; Cy doesn't
  })

  it('stores a rider’s garage and highlight, linked only to their own rides', async () => {
    const g = await ana.c.from('garage_bikes').insert({ bike_id: 're-himalayan-450', status: 'owned', year: 2024, nickname: 'Yeti', mods: 'Crash guard, Fog lamps' }).select('user_id').single()
    assert.equal(g.error, null, g.error?.message)
    assert.equal(g.data!.user_id, ana.id)
    const ride = await ana.c.from('rides').insert({ title: 'Sinhagad sunrise', ridden_on: new Date().toISOString().slice(0, 10), km: 36 }).select('id').single()
    const benRide = await ben.c.from('rides').insert({ title: 'Ben ride', ridden_on: new Date().toISOString().slice(0, 10), km: 10 }).select('id').single()
    assert.equal((await ana.c.from('ride_highlights').insert({ kind: 'best', title: 'Sinhagad at dawn', ride_id: ride.data!.id })).error, null)
    assert.ok((await ana.c.from('ride_highlights').insert({ kind: 'worst', title: 'Not mine', ride_id: benRide.data!.id })).error, 'cannot link someone else’s ride')
    assert.ok((await ana.c.from('ride_highlights').insert({ kind: 'best', title: 'Duplicate' })).error, 'one highlight per kind')
  })

  it('uploads photos only into the rider’s own folder, as JPEG', async () => {
    photoPath = `${ana.id}/${crypto.randomUUID()}.jpg`
    const up = await ana.c.storage.from('ride-photos').upload(photoPath, jpeg, { contentType: 'image/jpeg' })
    assert.equal(up.error, null, up.error?.message)
    assert.equal((await ana.c.from('ride_photos').insert({ path: photoPath, caption: 'Fort walls' })).error, null)
    assert.ok((await ben.c.storage.from('ride-photos').upload(`${ana.id}/${crypto.randomUUID()}.jpg`, jpeg, { contentType: 'image/jpeg' })).error, 'not into another rider’s folder')
    assert.ok((await ben.c.from('ride_photos').insert({ path: `${ana.id}/fake.jpg` })).error, 'no rows pointing at another rider’s folder')
    assert.ok((await ana.c.storage.from('ride-photos').upload(`${ana.id}/x.png`, new Blob(['x'], { type: 'image/png' }), { contentType: 'image/png' })).error, 'JPEG only')
  })

  it('lets everyone see a public profile’s garage, highlights and photos, but never edit them', async () => {
    for (const r of [ben, cy]) {
      assert.equal((await r.c.from('garage_bikes').select('id').eq('user_id', ana.id)).data!.length, 1)
      assert.equal((await r.c.from('ride_highlights').select('kind').eq('user_id', ana.id)).data!.length, 1)
      assert.equal((await r.c.from('ride_photos').select('id').eq('user_id', ana.id)).data!.length, 1)
      const signed = await r.c.storage.from('ride-photos').createSignedUrl(photoPath, 60)
      assert.equal(signed.error, null, signed.error?.message)
    }
    await cy.c.from('garage_bikes').update({ nickname: 'hacked' }).eq('user_id', ana.id)
    await cy.c.from('ride_photos').delete().eq('user_id', ana.id)
    await cy.c.storage.from('ride-photos').remove([photoPath])
    assert.equal((await ana.c.from('garage_bikes').select('nickname').eq('user_id', ana.id).single()).data!.nickname, 'Yeti')
    assert.equal((await ana.c.from('ride_photos').select('id').eq('user_id', ana.id)).data!.length, 1)
    assert.equal((await ana.c.storage.from('ride-photos').createSignedUrl(photoPath, 60)).error, null, 'file still there')
  })

  it('hides them from non-followers (followers only) and from everyone (private)', async () => {
    assert.equal((await ana.c.from('profiles').update({ profile_visibility: 'followers' }).eq('id', ana.id)).error, null)
    assert.equal((await ben.c.from('garage_bikes').select('id').eq('user_id', ana.id)).data!.length, 1, 'follower sees')
    assert.equal((await cy.c.from('garage_bikes').select('id').eq('user_id', ana.id)).data!.length, 0, 'non-follower does not')
    assert.equal((await cy.c.from('ride_photos').select('id').eq('user_id', ana.id)).data!.length, 0)
    assert.ok((await cy.c.storage.from('ride-photos').createSignedUrl(photoPath, 60)).error, 'non-follower cannot open the file')
    await ana.c.from('profiles').update({ profile_visibility: 'private' }).eq('id', ana.id)
    assert.equal((await ben.c.from('ride_highlights').select('kind').eq('user_id', ana.id)).data!.length, 0)
    assert.ok((await ben.c.storage.from('ride-photos').createSignedUrl(photoPath, 60)).error)
    assert.equal((await ana.c.from('garage_bikes').select('id').eq('user_id', ana.id)).data!.length, 1, 'the rider still sees their own')
  })

  it('lets the rider delete their photo file and row', async () => {
    assert.equal((await ana.c.storage.from('ride-photos').remove([photoPath])).error, null)
    assert.equal((await ana.c.from('ride_photos').delete().eq('path', photoPath)).error, null)
    assert.equal((await ana.c.from('ride_photos').select('id').eq('user_id', ana.id)).data!.length, 0)
  })
})
