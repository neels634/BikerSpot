// Security tests for the ride log, run through the real Supabase API as different riders.
// Same setup as community.test.ts: SUPABASE_URL=... SUPABASE_ANON_KEY=... npm run test:db (never production).
import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_ANON_KEY
const run = `r${Date.now().toString(36)}`

async function rider(name: string) {
  const c = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signUp({ email: `${name}.${run}@example.com`, password: 'password-123', options: { data: { username: `${name}_${run}`.slice(0, 20), display_name: name } } })
  assert.equal(error, null, error?.message)
  assert.ok(data.session, 'sign-up must return a session (turn off email confirmation for tests)')
  return { c, id: data.user!.id }
}

const ride = (over: Record<string, unknown> = {}) => ({ title: 'Sinhagad sunrise', ridden_on: '2026-10-01', km: 36, route_id: 'pune-sinhagad', ...over })

describe('ride log security', { skip: !url || !key ? 'set SUPABASE_URL and SUPABASE_ANON_KEY' : false }, () => {
  let a: Awaited<ReturnType<typeof rider>>, b: typeof a, c: typeof a
  const ids: Record<string, string> = {}

  before(async () => {
    a = await rider('ana')
    b = await rider('ben')
    c = await rider('cy')
    for (const v of ['public', 'followers', 'private']) {
      const { data, error } = await a.c.from('rides').insert(ride({ visibility: v, title: `${v} ride` })).select('id, user_id, verification').single()
      assert.equal(error, null, error?.message)
      assert.equal(data!.user_id, a.id)
      assert.equal(data!.verification, 'manual')
      ids[v] = data!.id
    }
  })

  it('never lets the app mark a ride verified or log it for someone else', async () => {
    assert.ok((await b.c.from('rides').insert(ride({ verification: 'gps' }))).error)
    assert.ok((await b.c.from('rides').insert(ride({ user_id: a.id }))).error)
    assert.ok((await a.c.from('rides').update({ verification: 'gps' }).eq('id', ids.public)).error)
  })

  it('rejects impossible rides', async () => {
    assert.ok((await a.c.from('rides').insert(ride({ km: 0 }))).error)
    assert.ok((await a.c.from('rides').insert(ride({ ridden_on: '2999-01-01' }))).error)
    assert.ok((await a.c.from('rides').insert(ride({ title: '   ' }))).error)
  })

  it('shows public rides to everyone, follower rides to followers, private rides to nobody else', async () => {
    const seen = async (who: typeof a) => (await who.c.from('rides').select('id').eq('user_id', a.id)).data!.map((r) => r.id).sort()
    assert.deepEqual(await seen(a), [ids.public, ids.followers, ids.private].sort())
    assert.deepEqual(await seen(b), [ids.public])
    assert.equal((await b.c.from('follows').insert({ followee_id: a.id })).error, null)
    assert.deepEqual(await seen(b), [ids.public, ids.followers].sort())
    assert.deepEqual(await seen(c), [ids.public])
  })

  it('lets only the owner edit or delete a ride', async () => {
    assert.equal((await b.c.from('rides').update({ title: 'hijacked' }).eq('id', ids.public).select()).data?.length, 0)
    assert.equal((await b.c.from('rides').delete().eq('id', ids.public).select()).data?.length, 0)
    assert.equal((await a.c.from('rides').update({ title: 'Renamed' }).eq('id', ids.public).select('title')).data?.[0]?.title, 'Renamed')
    assert.equal((await a.c.from('rides').delete().eq('id', ids.private).select()).data?.length, 1)
  })
})
