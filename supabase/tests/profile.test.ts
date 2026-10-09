// Security tests for profile details, run through the real Supabase API.
// Same setup as community.test.ts: SUPABASE_URL=... SUPABASE_ANON_KEY=... npm run test:db (never production).
import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_ANON_KEY
const run = `p${Date.now().toString(36)}`

async function rider(name: string) {
  const c = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signUp({ email: `${name}.${run}@example.com`, password: 'password-123', options: { data: { username: `${name}_${run}`.slice(0, 20), display_name: name } } })
  assert.equal(error, null, error?.message)
  assert.ok(data.session, 'sign-up must return a session (turn off email confirmation for tests)')
  return { c, id: data.user!.id }
}

const tinyJpeg = `data:image/jpeg;base64,${'A'.repeat(400)}`

describe('profile details', { skip: !url || !key ? 'set SUPABASE_URL and SUPABASE_ANON_KEY' : false }, () => {
  let a: Awaited<ReturnType<typeof rider>>, b: typeof a
  before(async () => {
    a = await rider('pia')
    b = await rider('raj')
  })

  it('starts new riders un-onboarded with empty details', async () => {
    const { data } = await a.c.from('profiles').select('onboarded, about, interests, avatar_url, riding_since').eq('id', a.id).single()
    assert.deepEqual(data, { onboarded: false, about: '', interests: [], avatar_url: null, riding_since: null })
  })

  it('lets a rider fill in their own profile and finish onboarding', async () => {
    const patch = { avatar_url: tinyJpeg, about: 'Weekend ghat rider.', riding_since: 2019, riding_style: 'Touring', interests: ['Mountains', 'Photography'], bike: 'Himalayan 450', onboarded: true }
    const { error } = await a.c.from('profiles').update(patch).eq('id', a.id)
    assert.equal(error, null, error?.message)
    const seen = (await b.c.from('profiles').select('avatar_url, about, riding_since, riding_style, interests, bike').eq('id', a.id).single()).data
    assert.deepEqual(seen, { avatar_url: tinyJpeg, about: patch.about, riding_since: 2019, riding_style: 'Touring', interests: patch.interests, bike: patch.bike }, 'other riders can view it')
  })

  it('never lets someone edit another rider’s profile', async () => {
    await b.c.from('profiles').update({ about: 'hacked', avatar_url: null }).eq('id', a.id)
    const row = (await a.c.from('profiles').select('about, avatar_url').eq('id', a.id).single()).data
    assert.deepEqual(row, { about: 'Weekend ghat rider.', avatar_url: tinyJpeg })
  })

  it('rejects photos that are not small JPEG data URLs, and out-of-range details', async () => {
    assert.ok((await b.c.from('profiles').update({ avatar_url: 'https://evil.example/x.png' }).eq('id', b.id)).error)
    assert.ok((await b.c.from('profiles').update({ avatar_url: `data:image/jpeg;base64,${'A'.repeat(70000)}` }).eq('id', b.id)).error)
    assert.ok((await b.c.from('profiles').update({ riding_since: 1900 }).eq('id', b.id)).error)
    assert.ok((await b.c.from('profiles').update({ interests: Array(9).fill('x') }).eq('id', b.id)).error)
    assert.ok((await b.c.from('profiles').update({ about: 'x'.repeat(601) }).eq('id', b.id)).error)
  })
})
