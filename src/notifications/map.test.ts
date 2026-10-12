import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { describe as say, toNotification } from './map.ts'

const row = (over: Record<string, unknown> = {}) => ({
  id: 'n1', type: 'like', created_at: '2026-10-12T05:00:00Z', read_at: null, booking_ref: null,
  actor: { id: 'u2', username: 'raj', display_name: 'Raj Patil', hue: 20, avatar_url: null },
  post: { id: 'p1', content: 'Sunrise at Sinhagad' }, community: null, tour: null, ...over,
})

describe('notifications', () => {
  it('maps rows, including missing embeds', () => {
    const n = toNotification(row())
    assert.equal(n.actor?.displayName, 'Raj Patil')
    assert.equal(n.read, false)
    const v = toNotification(row({ type: 'organizer_verified', actor: null, post: null, read_at: '2026-10-12T06:00:00Z' }))
    assert.equal(v.actor, null)
    assert.equal(v.read, true)
  })

  it('describes each kind with a link to where it happened', () => {
    assert.deepEqual(say(toNotification(row())), { text: 'Raj Patil liked your post: “Sunrise at Sinhagad”', link: '/post/p1' })
    assert.equal(say(toNotification(row({ type: 'follow', post: null }))).link, '/u/raj')
    assert.equal(say(toNotification(row({ type: 'join_request', post: null, community: { slug: 'night-owls', name: 'Night Owls' } }))).link, '/community/night-owls')
    const b = say(toNotification(row({ type: 'booking', post: null, tour: { id: 't1', title: 'Konkan Weekend' }, booking_ref: 'BS-ABC234' })))
    assert.equal(b.text, 'Raj Patil booked Konkan Weekend (BS-ABC234)')
    const c = say(toNotification(row({ type: 'tour_cancelled', post: null, tour: { id: 't1', title: 'Konkan Weekend' }, booking_ref: 'BS-ABC234' })))
    assert.equal(c.link, '/book-rides/bookings/BS-ABC234')
    assert.match(c.text, /full refund \(mock payment\)/)
    assert.equal(say(toNotification(row({ type: 'like', actor: null, post: null }))).text, 'A rider liked your post')
  })

  it('shortens long posts', () => {
    const long = 'x'.repeat(200)
    assert.ok(say(toNotification(row({ post: { id: 'p', content: long } }))).text.length < 100)
  })
})
