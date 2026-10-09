// Run with: npm test
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { NOW, day, dep, ride } from './fixtures.test-helpers.ts'
import { emptyFilters, filterRides, filtersFromParams, filtersToParams, isSearching } from './search.ts'

const RIDES = [
  ride({ id: 'goa', title: 'Pune to Goa Coastal', destination: 'Goa', stops: [{ name: 'Pune' }, { name: 'Kolhapur' }, { name: 'Goa' }], km: 950, days: 4, basePrice: 18000, categories: ['coastal', 'long'], departures: [dep('g1', 20, 12, 2)] }),
  ride({ id: 'night', title: 'Lonavala Night Ride', destination: 'Lonavala', from: 'Mumbai', km: 180, days: 1, basePrice: 2500, categories: ['night'], difficulty: 'Moderate', departures: [dep('n1', 6, 8, 6), dep('n2', 13, 8, 0)] }),
  ride({ id: 'leh', title: 'Manali to Leh', destination: 'Leh', from: 'Manali', km: 480, days: 8, basePrice: 45000, categories: ['mountain', 'long'], difficulty: 'Challenging', maxPerBooking: 3, groupBookings: false, organizerId: 'o2', departures: [dep('l1', 60, 10, 10)] }),
  ride({ id: 'old', title: 'Departed Ride', departures: [dep('o1', -5)] }),
  ride({ id: 'off', title: 'Cancelled Ride', status: 'cancelled' }),
]
const run = (patch: Partial<typeof emptyFilters>) => filterRides(RIDES, { ...emptyFilters, ...patch }, NOW)
const ids = (rs: { id: string }[]) => rs.map((r) => r.id)

describe('search and filters', () => {
  it('returns active rides with an upcoming departure, sold-out ones included until seats are required', () => {
    assert.deepEqual(ids(run({})).sort(), ['goa', 'leh', 'night'])
    assert.ok(!ids(run({ open: true })).includes('leh'), 'leh is sold out')
  })
  it('matches destination against destination, title and stops (case-insensitive)', () => {
    assert.deepEqual(ids(run({ q: 'GOA' })), ['goa'])
    assert.deepEqual(ids(run({ q: 'kolhapur' })), ['goa'])
  })
  it('filters by starting city, category, difficulty, duration, price and distance', () => {
    assert.deepEqual(ids(run({ from: 'mumbai' })), ['night'])
    assert.deepEqual(ids(run({ cats: ['night'] })), ['night'])
    assert.deepEqual(ids(run({ diffs: ['Challenging'] })), ['leh'])
    assert.deepEqual(ids(run({ duration: 'short' })), ['night'])
    assert.deepEqual(ids(run({ min: 10000, max: 20000 })), ['goa'])
    assert.deepEqual(ids(run({ dist: 'l' })), ['goa'])
  })
  it('filters by group bookings and organizer', () => {
    assert.ok(!ids(run({ group: 'group' })).includes('leh'))
    assert.deepEqual(ids(run({ org: 'o2' })), ['leh'])
  })
  it('respects departure date and seats needed', () => {
    assert.deepEqual(ids(run({ date: day(400) })), [])
    assert.ok(!ids(run({ riders: 4 })).includes('leh'), 'max 3 per booking')
    assert.ok(ids(run({ riders: 4 })).includes('night'), 'the first night departure has 2 seats left, the second has 8')
    assert.ok(!ids(run({ riders: 4, date: day(14) })).includes('night'), 'no night departure on or after day 14')
  })
  it('sorts by price, duration, and soonest departure by default', () => {
    assert.deepEqual(ids(run({ sort: 'price-asc' })), ['night', 'goa', 'leh'])
    assert.deepEqual(ids(run({ sort: 'price-desc' })), ['leh', 'goa', 'night'])
    assert.deepEqual(ids(run({ sort: 'duration' })), ['night', 'goa', 'leh'])
    assert.deepEqual(ids(run({})), ['night', 'goa', 'leh'])
  })
  it('round-trips filters through URL params', () => {
    const f = { ...emptyFilters, q: 'goa', riders: 3, cats: ['coastal' as const], min: 1000, diffs: ['Easy' as const], open: true, sort: 'price-asc' as const }
    assert.deepEqual(filtersFromParams(filtersToParams(f)), f)
    assert.equal(filtersFromParams(new URLSearchParams('sort=rating')).sort, 'recommended', 'unknown sorts fall back')
    assert.equal(isSearching(emptyFilters), false)
    assert.equal(isSearching({ ...emptyFilters, q: 'x' }), true)
  })
})
