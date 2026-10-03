import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SAMPLE_RIDES } from './data.ts'
import { emptyFilters, filterRides, filtersFromParams, filtersToParams, isSearching } from './search.ts'
import { seatsLeft } from './service.ts'

const NOW = Date.now()
const run = (patch: Partial<typeof emptyFilters>, bookings = [] as never[]) => filterRides(SAMPLE_RIDES, { ...emptyFilters, ...patch }, bookings, NOW)
const ids = (rs: { id: string }[]) => rs.map((r) => r.id)

describe('search and filters', () => {
  it('returns all active rides that have an upcoming departure when nothing is set', () => {
    assert.equal(run({}).length, SAMPLE_RIDES.length)
  })
  it('matches destination against destination, title and stops (case-insensitive)', () => {
    assert.deepEqual(ids(run({ q: 'GOA' })), ['pune-goa-coastal'])
    assert.ok(ids(run({ q: 'kolhapur' })).includes('pune-goa-coastal')) // a stop
  })
  it('filters by starting city, category, difficulty and duration', () => {
    assert.ok(run({ from: 'mumbai' }).every((r) => r.from === 'Mumbai'))
    assert.ok(run({ cats: ['night'] }).every((r) => r.categories.includes('night')))
    assert.ok(run({ diffs: ['Challenging'] }).every((r) => r.difficulty === 'Challenging'))
    assert.ok(run({ duration: 'short' }).every((r) => r.days <= 2))
    assert.ok(run({ duration: 'long' }).every((r) => r.days >= 6))
  })
  it('filters by price range and distance band', () => {
    const r = run({ min: 5000, max: 10000 })
    assert.ok(r.length > 0 && r.every((x) => x.basePrice >= 5000 && x.basePrice <= 10000))
    assert.ok(run({ dist: 'l' }).every((x) => x.km >= 900))
  })
  it('filters by solo / group availability and organizer', () => {
    assert.ok(run({ group: 'group' }).every((r) => r.groupBookings))
    assert.ok(!ids(run({ group: 'group' })).includes('spiti-expedition')) // sample ride that does not take group bookings
    assert.ok(run({ org: 'org-highline' }).every((r) => r.organizerId === 'org-highline'))
  })
  it('respects departure date and seats needed', () => {
    const far = new Date(NOW + 400 * 86_400_000).toISOString().slice(0, 10)
    assert.equal(run({ date: far }).length, 0)
    assert.ok(!ids(run({ riders: 6 })).includes('manali-leh')) // max 3 per booking
    const ride = SAMPLE_RIDES.find((r) => r.id === 'lonavala-night-ride')!
    const left = Math.max(...ride.departures.map((d) => seatsLeft(d, [])))
    assert.equal(ids(run({ riders: 6, open: true })).includes('lonavala-night-ride'), left >= 6)
  })
  it('sorts correctly', () => {
    const asc = run({ sort: 'price-asc' }).map((r) => r.basePrice)
    assert.deepEqual(asc, [...asc].sort((a, b) => a - b))
    const desc = run({ sort: 'price-desc' }).map((r) => r.basePrice)
    assert.deepEqual(desc, [...desc].sort((a, b) => b - a))
    const dur = run({ sort: 'duration' }).map((r) => r.days)
    assert.deepEqual(dur, [...dur].sort((a, b) => a - b))
    const rt = run({ sort: 'rating' }).map((r) => r.rating?.avg ?? -1)
    assert.deepEqual(rt, [...rt].sort((a, b) => b - a))
  })
  it('round-trips filters through URL params', () => {
    const f = { ...emptyFilters, q: 'goa', riders: 3, cats: ['coastal' as const], min: 1000, diffs: ['Easy' as const], open: true, sort: 'price-asc' as const }
    assert.deepEqual(filtersFromParams(filtersToParams(f)), f)
    assert.equal(isSearching(emptyFilters), false)
    assert.equal(isSearching({ ...emptyFilters, q: 'x' }), true)
  })
})
