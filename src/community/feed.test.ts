// Run with: npm test
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { groupCommunities, searchTerm, tabTypes, toCommunity, toPost, toProfile, validateCommunity, validatePost, withLike } from './feed.ts'
import type { Community } from './types.ts'

const community = (over: Partial<Community>): Community => ({
  id: 'c', slug: 'c', name: 'C', description: '', category: 'group', brand: null, visibility: 'public', rules: [], hue: 0, ownerId: null, memberCount: 0, ...over,
})

describe('row mapping', () => {
  it('maps a post row with embedded author and community', () => {
    const p = toPost({
      id: 'p1', type: 'ride', content: 'Sunrise run', route_id: 'pune-sinhagad', like_count: 3, comment_count: 1, created_at: '2026-10-09T05:00:00Z',
      author: { id: 'u1', username: 'asha', display_name: 'Asha', hue: 40 }, community: { id: 'c1', slug: 'konkan', name: 'Konkan Coast Riders' },
    })
    assert.equal(p.author.displayName, 'Asha')
    assert.equal(p.community?.slug, 'konkan')
    assert.equal(p.routeId, 'pune-sinhagad')
    assert.equal(p.likeCount, 3)
  })

  it('handles posts outside a community and deleted authors', () => {
    const p = toPost({ id: 'p2', type: 'text', content: 'x', like_count: 0, comment_count: 0, created_at: '2026-10-09T05:00:00Z', author: null, community: null })
    assert.equal(p.community, null)
    assert.equal(p.author.displayName, 'Former rider')
    assert.equal(p.author.avatarUrl, null)
  })

  it('maps rider profile details, defaulting missing ones', () => {
    const r = toProfile({ id: 'u1', username: 'asha', display_name: 'Asha', hue: 40, avatar_url: 'data:image/jpeg;base64,AA', riding_since: 2019, interests: ['Mountains'], about: null })
    assert.equal(r.avatarUrl, 'data:image/jpeg;base64,AA')
    assert.equal(r.ridingSince, 2019)
    assert.deepEqual(r.interests, ['Mountains'])
    assert.equal(r.about, '')
    assert.equal(r.bike, '')
    assert.equal(toProfile({ id: 'u2', username: 'raj' }).ridingSince, null)
  })

  it('maps communities with defaults for empty columns', () => {
    const c = toCommunity({ id: 'c1', slug: 'x', name: 'X', description: null, category: 'brand', brand: 'KTM', visibility: 'public', rules: null, hue: 3, owner_id: null, member_count: 7 })
    assert.deepEqual([c.description, c.rules, c.memberCount, c.ownerId], ['', [], 7, null])
  })
})

describe('feeds and likes', () => {
  it('maps tabs to post types', () => {
    assert.equal(tabTypes('all'), null)
    assert.deepEqual(tabTypes('rides'), ['ride', 'route'])
    assert.deepEqual(tabTypes('events'), ['event'])
  })

  it('flips like counts without going negative', () => {
    const p = toPost({ id: 'p', type: 'text', content: 'x', like_count: 0, comment_count: 0, created_at: '', author: null, community: null })
    assert.equal(withLike(p, true).likeCount, 1)
    assert.equal(withLike(p, false).likeCount, 0)
  })
})

describe('community sidebar', () => {
  const list = [
    community({ id: 'b', name: 'KTM Riders', category: 'brand', memberCount: 5 }),
    community({ id: 'm', name: 'Duke Riders', category: 'model', memberCount: 9 }),
    community({ id: 'g', name: 'Sunday Crew', memberCount: 2 }),
    community({ id: 'p', name: 'Secret Crew', visibility: 'private', ownerId: 'owner' }),
  ]

  it('hides private groups from non-members but shows them to members and owners', () => {
    assert.ok(!groupCommunities(list, {}, 'someone').visible.some((c) => c.id === 'p'))
    assert.ok(groupCommunities(list, { p: 'pending' }, 'someone').visible.some((c) => c.id === 'p'))
    assert.ok(groupCommunities(list, {}, 'owner').visible.some((c) => c.id === 'p'))
  })

  it('puts joined communities first and sorts sections by members', () => {
    const { sections } = groupCommunities(list, { g: 'active' }, 'someone')
    assert.deepEqual(sections.map((s) => s.title), ['Your Communities', 'Brand Communities', 'Models & Interests'])
    assert.equal(sections[0].items[0].id, 'g')
  })

  it('filters by search text', () => {
    assert.deepEqual(groupCommunities(list, {}, null, 'duke').visible.map((c) => c.id), ['m'])
  })
})

describe('input checks', () => {
  it('neutralises characters that would break a PostgREST filter', () => {
    assert.equal(searchTerm('  a,b(c)  '), 'a b c')
    assert.equal(searchTerm('100%_x'), '100\\%\\_x')
    assert.equal(searchTerm(',,,'), '')
    assert.equal(searchTerm('x'.repeat(80)).length, 40)
  })

  it('validates posts and communities', () => {
    assert.ok(validatePost('   '))
    assert.ok(validatePost('x'.repeat(501)))
    assert.equal(validatePost('Hello riders'), null)
    assert.equal(validatePost('', 1), null, 'a photo-only post is fine')
    assert.ok(validatePost('', 0))
    assert.ok(validatePost('Too many', 5))
    assert.ok(validateCommunity({ name: 'ab', description: '', rules: [] }))
    assert.ok(validateCommunity({ name: 'Good name', description: '', rules: Array(11).fill('r') }))
    assert.equal(validateCommunity({ name: 'Good name', description: '', rules: ['Be kind'] }), null)
  })
})
