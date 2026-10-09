// Security tests for the community schema, run through the real Supabase API as different riders.
// Needs a Supabase project (or local stack) with the migrations applied and email confirmation turned off:
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... npm run test:db
// Each run signs up fresh users, so it is safe to repeat; do not point it at production.
import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_ANON_KEY
const run = Date.now().toString(36)

const client = () => createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } })

async function rider(name: string) {
  const c = client()
  const username = `${name}_${run}`.slice(0, 20)
  const { data, error } = await c.auth.signUp({ email: `${name}.${run}@example.com`, password: 'password-123', options: { data: { username, display_name: name } } })
  assert.equal(error, null, error?.message)
  assert.ok(data.session, 'sign-up must return a session (turn off email confirmation for tests)')
  return { c, id: data.user!.id, username }
}

describe('community security', { skip: !url || !key ? 'set SUPABASE_URL and SUPABASE_ANON_KEY' : false }, () => {
  let a: Awaited<ReturnType<typeof rider>>, b: typeof a, c: typeof a
  let open: { id: string; slug: string }, priv: { id: string }

  before(async () => {
    a = await rider('alice')
    b = await rider('bob')
    c = await rider('carol')
  })

  it('creates a profile from sign-up metadata and rejects taken or missing usernames', async () => {
    const { data } = await a.c.from('profiles').select('username, display_name').eq('id', a.id).single()
    assert.deepEqual(data, { username: a.username, display_name: 'alice' })
    const anon = client()
    assert.equal((await anon.rpc('username_available', { name: a.username.toUpperCase() })).data, false)
    assert.equal((await anon.rpc('username_available', { name: `free_${run}` })).data, true)
    const dup = await anon.auth.signUp({ email: `dup.${run}@example.com`, password: 'password-123', options: { data: { username: a.username, display_name: 'x' } } })
    assert.ok(dup.error)
    const none = await anon.auth.signUp({ email: `none.${run}@example.com`, password: 'password-123' })
    assert.ok(none.error)
  })

  it('hides everything from signed-out visitors', async () => {
    const anon = client()
    for (const t of ['profiles', 'posts', 'communities']) assert.ok((await anon.from(t).select('*').limit(1)).error, t)
  })

  it('lets riders edit only their own display fields', async () => {
    assert.equal((await a.c.from('profiles').update({ bio: 'Ghat lover' }).eq('id', a.id)).error, null)
    await b.c.from('profiles').update({ bio: 'hacked' }).eq('id', a.id)
    assert.equal((await a.c.from('profiles').select('bio').eq('id', a.id).single()).data?.bio, 'Ghat lover')
    assert.ok((await a.c.from('profiles').update({ username: 'stolen' }).eq('id', a.id)).error)
  })

  it('creates communities owned by the creator with a generated slug', async () => {
    const { data, error } = await a.c.from('communities').insert({ name: 'Sahyadri Sunday Crew', description: 'Early rides' }).select('id, slug, owner_id, category').single()
    assert.equal(error, null, error?.message)
    assert.match(data!.slug, /^sahyadri-sunday-crew-[a-f0-9]{4}$/)
    assert.equal(data!.owner_id, a.id)
    assert.equal(data!.category, 'group')
    assert.equal((await a.c.from('communities').select('member_count').eq('id', data!.id).single()).data?.member_count, 1, 'owner is the first member')
    open = data!
    assert.ok((await a.c.from('communities').insert({ name: 'Fake brand', category: 'brand' } as never)).error, 'category is not writable')
  })

  it('requires membership to post, and counts members', async () => {
    assert.ok((await b.c.from('posts').insert({ community_id: open.id, content: 'hi' })).error)
    assert.equal((await b.c.from('community_members').insert({ community_id: open.id })).error, null)
    assert.equal((await b.c.from('communities').select('member_count').eq('id', open.id).single()).data?.member_count, 2)
    assert.equal((await b.c.from('posts').insert({ community_id: open.id, content: 'Joined!', type: 'text' })).error, null)
    assert.ok((await b.c.from('posts').insert({ content: 'spoof', author_id: a.id } as never)).error, 'author is not writable')
    assert.ok((await b.c.from('posts').insert({ content: 'x', like_count: 99 } as never)).error, 'counters are not writable')
  })

  it('keeps private community posts and members to approved members', async () => {
    const { data } = await a.c.from('communities').insert({ name: 'Inner Circle', visibility: 'private' }).select('id').single()
    priv = data!
    assert.equal((await a.c.from('posts').insert({ community_id: priv.id, content: 'secret meet point' })).error, null)

    assert.equal((await b.c.from('community_members').insert({ community_id: priv.id })).error, null)
    const mine = await b.c.from('community_members').select('status').eq('community_id', priv.id).eq('user_id', b.id).single()
    assert.equal(mine.data?.status, 'pending')
    assert.equal((await b.c.from('posts').select('id').eq('community_id', priv.id)).data?.length, 0)
    assert.ok((await b.c.from('posts').insert({ community_id: priv.id, content: 'let me in' })).error)
    assert.equal((await c.c.from('community_members').select('user_id').eq('community_id', priv.id)).data?.length, 0)
    assert.equal((await b.c.from('community_members').update({ status: 'active' }).eq('community_id', priv.id).eq('user_id', b.id).select()).data?.length, 0, 'cannot approve yourself')

    assert.equal((await a.c.from('community_members').update({ status: 'active' }).eq('community_id', priv.id).eq('user_id', b.id)).error, null)
    assert.equal((await b.c.from('posts').select('content').eq('community_id', priv.id)).data?.[0]?.content, 'secret meet point')
    assert.equal((await c.c.from('posts').select('id').eq('community_id', priv.id)).data?.length, 0)
  })

  it('counts likes and comments, one like per rider', async () => {
    const { data: post } = await a.c.from('posts').insert({ content: 'Tamhini is green again', type: 'ride' }).select('id').single()
    assert.equal((await b.c.from('post_likes').insert({ post_id: post!.id })).error, null)
    assert.ok((await b.c.from('post_likes').insert({ post_id: post!.id })).error)
    assert.ok((await c.c.from('post_likes').insert({ post_id: post!.id, user_id: a.id } as never)).error)
    assert.equal((await c.c.from('comments').insert({ post_id: post!.id, content: 'Going Sunday' })).error, null)
    let row = (await a.c.from('posts').select('like_count, comment_count').eq('id', post!.id).single()).data
    assert.deepEqual(row, { like_count: 1, comment_count: 1 })
    await b.c.from('post_likes').delete().eq('post_id', post!.id)
    row = (await a.c.from('posts').select('like_count, comment_count').eq('id', post!.id).single()).data
    assert.equal(row?.like_count, 0)
  })

  it('lets only authors (and community owners) delete posts', async () => {
    const { data: post } = await a.c.from('posts').insert({ content: 'mine' }).select('id').single()
    assert.equal((await b.c.from('posts').delete().eq('id', post!.id).select()).data?.length, 0)
    assert.equal((await a.c.from('posts').delete().eq('id', post!.id).select()).data?.length, 1)
    const bobs = (await b.c.from('posts').select('id').eq('community_id', open.id).eq('author_id', b.id).single()).data
    assert.equal((await a.c.from('posts').delete().eq('id', bobs!.id).select()).data?.length, 1, 'owner moderates their community')
  })

  it('stops the owner leaving their own community but lets members leave', async () => {
    assert.equal((await a.c.from('community_members').delete().eq('community_id', open.id).eq('user_id', a.id).select()).data?.length, 0)
    assert.equal((await b.c.from('community_members').delete().eq('community_id', open.id).eq('user_id', b.id).select()).data?.length, 1)
    assert.equal((await a.c.from('communities').select('member_count').eq('id', open.id).single()).data?.member_count, 1)
  })

  it('follows as yourself only, never yourself', async () => {
    assert.equal((await b.c.from('follows').insert({ followee_id: a.id })).error, null)
    assert.ok((await a.c.from('follows').insert({ followee_id: a.id })).error)
    assert.ok((await c.c.from('follows').insert({ followee_id: a.id, follower_id: b.id } as never)).error)
    const { count } = await c.c.from('follows').select('*', { count: 'exact', head: true }).eq('followee_id', a.id)
    assert.equal(count, 1)
  })

  it('serves the feed with authors and communities embedded', async () => {
    const { data, error } = await b.c.from('posts').select('id, content, author:profiles!posts_author_id_fkey(username), community:communities(slug)').order('created_at', { ascending: false }).limit(5)
    assert.equal(error, null, error?.message)
    assert.ok(data!.some((p) => (p.author as unknown as { username: string }).username === a.username))
  })
})
