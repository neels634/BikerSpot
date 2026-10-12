// Security tests for notifications and organizer verification, run through the real Supabase API.
// Same setup as community.test.ts: SUPABASE_URL=... SUPABASE_ANON_KEY=... npm run test:db (never production).
// The admin step (approving an organizer) needs SUPABASE_DB_URL for psql; without it that test is skipped.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { before, describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_ANON_KEY
const dbUrl = process.env.SUPABASE_DB_URL
const run = `n${Date.now().toString(36)}`

async function rider(name: string) {
  const c = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signUp({ email: `${name}.${run}@example.com`, password: 'password-123', options: { data: { username: `${name}_${run}`.slice(0, 20), display_name: name } } })
  assert.equal(error, null, error?.message)
  assert.ok(data.session, 'sign-up must return a session (turn off email confirmation for tests)')
  return { c, id: data.user!.id }
}
type Rider = Awaited<ReturnType<typeof rider>>
const inbox = async (r: Rider) => (await r.c.from('notifications').select('type, actor_id, post_id, community_id, tour_id, booking_ref, read_at').order('created_at')).data ?? []
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const person = { fullName: 'Ana Rao', age: 30, phone: '9876543210', email: 'a@example.com', emergencyName: 'Contact Person', emergencyPhone: '9123456789', bike: 'Classic 350', experience: '3to5' }

describe('notifications', { skip: !url || !key ? 'set SUPABASE_URL and SUPABASE_ANON_KEY' : false }, () => {
  let ana: Rider, ben: Rider, org: Rider
  let postId: string
  before(async () => {
    ;[ana, ben, org] = await Promise.all(['nana', 'nben', 'norg'].map(rider))
    const p = await ana.c.from('posts').insert({ content: 'Sunrise at Sinhagad' }).select('id').single()
    assert.equal(p.error, null, p.error?.message)
    postId = p.data!.id
  })

  it('notifies the author about likes and replies, not themselves, and drops a taken-back like', async () => {
    await ben.c.from('post_likes').insert({ post_id: postId })
    await ben.c.from('comments').insert({ post_id: postId, content: 'Beautiful!' })
    await ana.c.from('post_likes').insert({ post_id: postId }) // own like: no notification
    let n = await inbox(ana)
    assert.deepEqual(n.map((x) => [x.type, x.actor_id, x.post_id]), [['like', ben.id, postId], ['comment', ben.id, postId]])
    await ben.c.from('post_likes').delete().eq('post_id', postId).eq('user_id', ben.id)
    await ben.c.from('post_likes').insert({ post_id: postId })
    n = await inbox(ana)
    assert.equal(n.filter((x) => x.type === 'like').length, 1, 'like / unlike / like does not stack')
  })

  it('notifies on follows and on private community join requests and approvals', async () => {
    await ben.c.from('follows').insert({ followee_id: ana.id })
    assert.ok((await inbox(ana)).some((x) => x.type === 'follow' && x.actor_id === ben.id))
    const c = await ana.c.from('communities').insert({ name: `Night Owls ${run}`, visibility: 'private' }).select('id').single()
    assert.equal(c.error, null, c.error?.message)
    await ben.c.from('community_members').insert({ community_id: c.data!.id })
    assert.ok((await inbox(ana)).some((x) => x.type === 'join_request' && x.community_id === c.data!.id))
    const ok = await ana.c.from('community_members').update({ status: 'active' }).eq('community_id', c.data!.id).eq('user_id', ben.id)
    assert.equal(ok.error, null, ok.error?.message)
    assert.ok((await inbox(ben)).some((x) => x.type === 'join_approved' && x.actor_id === ana.id))
    assert.ok(!(await inbox(ana)).some((x) => x.type === 'join_request' && x.community_id === c.data!.id), 'handled request is cleared')
  })

  it('notifies organizers about bookings and cancellations, and riders when a tour is cancelled', async () => {
    const o = await org.c.from('organizers').insert({ name: `Notify Trails ${run}` }).select('id').single()
    const t = await org.c.from('tours').insert({ organizer_id: o.data!.id, title: 'Bhandardara Loop', destination: 'Bhandardara', start_from: 'Nashik', km: 100, days: 1, difficulty: 'Easy', base_price: 1000 }).select('id').single()
    assert.equal(t.error, null, t.error?.message)
    const d = await org.c.from('tour_departures').insert({ tour_id: t.data!.id, starts_on: day(20), seats_total: 5 }).select('id').single()
    const b = await ana.c.rpc('create_booking', { p_departure: d.data!.id, p_riders: [person], p_addons: {}, p_idempotency_key: `k-${run}-1`, p_payment_ref: 'MOCK' })
    assert.equal(b.error, null, b.error?.message)
    assert.ok((await inbox(org)).some((x) => x.type === 'booking' && x.actor_id === ana.id && x.booking_ref === b.data.ref))
    const cancel = await ana.c.rpc('cancel_booking', { p_ref: b.data.ref })
    assert.equal(cancel.error, null, cancel.error?.message)
    assert.ok((await inbox(org)).some((x) => x.type === 'booking_cancelled' && x.booking_ref === b.data.ref))
    const b2 = await ben.c.rpc('create_booking', { p_departure: d.data!.id, p_riders: [{ ...person, fullName: 'Ben Shah', phone: '9876500000' }], p_addons: {}, p_idempotency_key: `k-${run}-2`, p_payment_ref: 'MOCK' })
    assert.equal(b2.error, null, b2.error?.message)
    assert.equal((await org.c.rpc('cancel_tour', { p_tour: t.data!.id })).error, null)
    assert.ok((await inbox(ben)).some((x) => x.type === 'tour_cancelled' && x.booking_ref === b2.data.ref && x.actor_id === org.id))
  })

  it('keeps notifications private, read-only except read_at, and never writable by riders', async () => {
    const mine = (await ana.c.from('notifications').select('id').limit(1).single()).data!
    assert.equal((await ben.c.from('notifications').select('id').eq('id', mine.id)).data!.length, 0, 'others cannot read them')
    assert.ok((await ben.c.from('notifications').insert({ user_id: ana.id, type: 'follow' })).error, 'no one can create them')
    assert.ok((await ana.c.from('notifications').update({ type: 'booking' }).eq('id', mine.id)).error, 'only read_at can change')
    await ben.c.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', mine.id)
    await ben.c.from('notifications').delete().eq('id', mine.id)
    const still = (await ana.c.from('notifications').select('read_at').eq('id', mine.id).single()).data
    assert.deepEqual(still, { read_at: null }, 'others cannot mark read or delete')
    assert.equal((await ana.c.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', mine.id)).error, null)
    assert.equal((await ana.c.from('notifications').delete().eq('id', mine.id)).error, null)
    assert.ok((await ana.c.rpc('notify', { recipient: ben.id, actor: ana.id, kind: 'follow' })).error, 'the helper is not callable')
  })
})

describe('organizer verification', { skip: !url || !key ? 'set SUPABASE_URL and SUPABASE_ANON_KEY' : false }, () => {
  let org: Rider, other: Rider
  let orgId: string
  before(async () => {
    ;[org, other] = await Promise.all(['vorg', 'voth'].map(rider))
    const o = await org.c.from('organizers').insert({ name: `Verify Trails ${run}`, contact: '9876543210' }).select('id').single()
    assert.equal(o.error, null, o.error?.message)
    orgId = o.data!.id
  })

  it('lets organizers ask for a check but never mark themselves verified', async () => {
    assert.ok((await org.c.from('organizers').update({ verified_at: new Date().toISOString() }).eq('id', orgId)).error)
    assert.ok((await org.c.from('organizers').insert({ name: 'x', verified_at: new Date().toISOString() })).error)
    const r = await org.c.rpc('request_organizer_verification')
    assert.equal(r.error, null, r.error?.message)
    const row = (await other.c.from('organizers').select('verified_at, verification_requested_at').eq('id', orgId).single()).data!
    assert.equal(row.verified_at, null)
    assert.ok(row.verification_requested_at)
    assert.ok((await other.c.rpc('request_organizer_verification')).error, 'riders without an organizer profile get an error')
  })

  it('shows the badge after an admin approves, notifies the organizer, and drops it when the name changes', { skip: !dbUrl ? 'set SUPABASE_DB_URL to run the admin step' : false }, () => {
    const sql = spawnSync('psql', [dbUrl!, '-v', 'ON_ERROR_STOP=1', '-qc', `update public.organizers set verified_at = now() where id = '${orgId}'`], { encoding: 'utf8' })
    assert.equal(sql.status, 0, sql.stderr)
    return (async () => {
      assert.ok((await other.c.from('organizers').select('verified_at').eq('id', orgId).single()).data!.verified_at)
      assert.ok((await org.c.from('notifications').select('type, actor_id')).data!.some((x) => x.type === 'organizer_verified' && x.actor_id === null))
      await org.c.from('organizers').update({ description: 'New description' }).eq('id', orgId)
      assert.ok((await other.c.from('organizers').select('verified_at').eq('id', orgId).single()).data!.verified_at, 'other edits keep the badge')
      await org.c.from('organizers').update({ name: `Renamed Trails ${run}` }).eq('id', orgId)
      const row = (await other.c.from('organizers').select('verified_at, verification_requested_at').eq('id', orgId).single()).data!
      assert.deepEqual(row, { verified_at: null, verification_requested_at: null })
    })()
  })
})
