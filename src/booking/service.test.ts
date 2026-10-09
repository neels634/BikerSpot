// Run with: npm test   (Node's built-in test runner; no extra dependencies)
// These cover the UI-side rules. The authoritative booking rules run in the database and are tested by
// supabase/tests/book_rides.test.ts (npm run test:db).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { NOW, dep, ride, rider } from './fixtures.test-helpers.ts'
import { addDays, cancellationQuote, daysUntil, nextDeparture, quote, seatsLeft, statusOf, toISODate, validateParticipant } from './service.ts'
import type { Booking } from './types.ts'

const booking = (over: Partial<Booking> = {}): Booking => ({
  ref: 'BS-TEST01', idempotencyKey: 'k1', userId: 'u1', rideId: 'r1', departureId: 'd1', riders: [rider()], addons: {},
  quote: quote(ride(), 1, {}), status: 'confirmed', payment: { mode: 'mock', status: 'mock-paid', transactionId: 'MOCK-1' }, createdAt: NOW, ...over,
})

describe('pricing (mirrors create_booking on the server)', () => {
  it('matches the server for the same booking: 2 riders, tee × 5 (capped to 2), van', () => {
    const q = quote(ride(), 2, { tee: 5, van: 3, bogus: 9 })
    // 20,000 + tee 1,000 + van 1,500 = 22,500; fee 2.5% = 563 (562.5 rounds up); GST 5% of 23,063 = 1,153
    assert.deepEqual([q.base, q.addons, q.subtotal, q.platformFee, q.gst, q.total], [20000, 2500, 22500, 563, 1153, 24216])
    assert.deepEqual(q.addonLines.map((l) => l.label), ['Ride tee × 2', 'Luggage van'])
  })
  it('agrees with the server test case without the van', () => {
    assert.equal(quote(ride(), 2, { tee: 5 }).total, 22601) // same figure asserted in supabase/tests/book_rides.test.ts
  })
})

describe('seats and dates', () => {
  it('counts seats left from the backend’s booked figure', () => {
    assert.equal(seatsLeft(dep('x', 10, 8, 3)), 5)
    assert.equal(seatsLeft(dep('x', 10, 4, 4)), 0)
  })
  it('finds the next bookable departure (tomorrow or later)', () => {
    const r = ride({ departures: [dep('past', -2), dep('today', 0), dep('soon', 3), dep('later', 9)] })
    assert.equal(nextDeparture(r, NOW)?.id, 'soon')
  })
  it('does date arithmetic in UTC days', () => {
    assert.equal(daysUntil(addDays(toISODate(NOW), 7), NOW), 7)
  })
})

describe('rider validation', () => {
  it('accepts a complete rider and flags bad fields', () => {
    assert.deepEqual(validateParticipant(rider(), ride(), true), {})
    assert.ok(validateParticipant(rider('X', { age: 15 }), ride(), false).age)
    assert.ok(validateParticipant(rider('X', { phone: '123' }), ride(), false).phone)
    assert.ok(validateParticipant(rider('X', { emergencyPhone: '9876543210' }), ride(), false).emergencyPhone, 'emergency contact must be someone else')
    assert.ok(validateParticipant(rider('X', { email: 'nope' }), ride(), true).email, 'lead rider needs an email')
    assert.ok(validateParticipant(rider('X', { experience: 'new' }), ride({ minExperience: '3to5' }), false).experience)
  })
})

describe('cancellation preview (mirrors cancel_booking on the server)', () => {
  const r = ride({ departures: [dep('d30', 30), dep('d5', 5), dep('d1', 1), dep('gone', -1)] })
  const pct = (d: string) => cancellationQuote(booking({ departureId: d }), r, r.departures.find((x) => x.id === d)!, NOW)
  it('applies the refund tiers', () => {
    assert.deepEqual([pct('d30').pct, pct('d5').pct, pct('d1').pct], [100, 50, 0])
    assert.equal(pct('d5').refund, Math.round(booking().quote.total / 2))
  })
  it('refuses departed or already-cancelled bookings', () => {
    assert.equal(pct('gone').allowed, false)
    assert.equal(cancellationQuote(booking({ status: 'cancelled' }), r, r.departures[0], NOW).allowed, false)
  })
  it('labels bookings upcoming, completed or cancelled', () => {
    assert.equal(statusOf(booking(), dep('a', 3), NOW), 'upcoming')
    assert.equal(statusOf(booking(), dep('a', -3), NOW), 'completed')
    assert.equal(statusOf(booking({ status: 'cancelled' }), dep('a', 3), NOW), 'cancelled')
  })
})
