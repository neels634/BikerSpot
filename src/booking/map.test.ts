// Run with: npm test
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { dep, ride } from './fixtures.test-helpers.ts'
import { departureDiff, rideToRow, toBooking, toRide } from './map.ts'

describe('Book Rides row mapping', () => {
  it('maps a tour row with its departures, sorted by date', () => {
    const r = toRide({
      id: 't1', organizer_id: 'o1', owner_id: 'u1', title: 'T', destination: 'D', start_from: 'Pune', stops: [], categories: ['coastal'], km: 100, days: 1,
      difficulty: 'Easy', base_price: 5000, solo_friendly: true, group_bookings: false, max_per_booking: 3, min_experience: 'lt1', description: '', experience_note: '',
      bike_types: '', roads: '', season: '', inclusions: [], exclusions: [], gear: [], safety: [], itinerary: [], addons: [], policy: { fullRefundDays: 7, partialDays: 3, partialPct: 50 },
      images: [], status: 'active',
      departures: [{ id: 'b', starts_on: '2026-12-02', seats_total: 10, seats_booked: 4 }, { id: 'a', starts_on: '2026-11-01', seats_total: 8, seats_booked: 0 }],
    })
    assert.deepEqual(r.departures.map((d) => [d.id, d.booked]), [['a', 0], ['b', 4]])
    assert.equal(r.from, 'Pune')
    assert.equal(r.groupBookings, false)
  })

  it('never sends ids, owner, status or seat counts when saving a tour', () => {
    const row = rideToRow(ride())
    for (const k of ['id', 'owner_id', 'organizer_id', 'status', 'departures']) assert.ok(!(k in row), k)
    assert.equal(row.start_from, 'Pune')
  })

  it('maps a booking row', () => {
    const b = toBooking({ ref: 'BS-AAAAAA', idempotency_key: 'k', user_id: 'u', tour_id: 't', departure_id: 'd', riders: [], addons: {}, quote: { total: 1 }, status: 'cancelled', payment: { mode: 'mock' }, created_at: '2026-10-01T00:00:00Z', cancelled_at: null, cancel_reason: 'organizer', refund: { pct: 100, amount: 1 } })
    assert.equal(b.rideId, 't')
    assert.equal(b.cancelledAt, undefined)
    assert.equal(b.cancelReason, 'organizer')
  })
})

describe('departure changes when editing a tour', () => {
  const before = [dep('keep', 10, 10), dep('grow', 12, 10), dep('move', 14, 10), dep('drop', 16, 10)]
  it('adds new dates, resizes changed capacity, removes dropped dates, and treats a moved date as remove + add', () => {
    const d = departureDiff(before, [
      { id: 'keep', date: before[0].date, seatsTotal: 10 },
      { id: 'grow', date: before[1].date, seatsTotal: 20 },
      { id: 'move', date: '2027-01-01', seatsTotal: 10 },
      { id: 'local-new', date: '2027-02-01', seatsTotal: 6 },
    ])
    assert.deepEqual(d.resize, [{ id: 'grow', seats_total: 20 }])
    assert.deepEqual(d.remove.sort(), ['drop', 'move'])
    assert.deepEqual(d.add, [{ starts_on: '2027-01-01', seats_total: 10 }, { starts_on: '2027-02-01', seats_total: 6 }])
  })
  it('creates every departure for a new tour', () => {
    assert.equal(departureDiff([], [{ id: 'x', date: '2027-01-01', seatsTotal: 5 }]).add.length, 1)
  })
})
