// Run with: npm test   (Node's built-in test runner; no extra dependencies)
import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { SAMPLE_RIDES } from './data.ts'
import { addDays, cancelBooking, cancellationQuote, createBooking, daysUntil, quote, seatsLeft, setDepartureSeats, statusOf, toISODate, validateParticipant } from './service.ts'
import type { BookingInput, Participant } from './types.ts'
import { useBookingStore } from './store.ts'
import { useStore } from '../store.ts'

const NOW = Date.parse('2026-10-03T09:00:00Z')
const rider = (name = 'Test Rider', over: Partial<Participant> = {}): Participant => ({
  fullName: name, age: 30, phone: '9876543210', email: 'a@b.co', emergencyName: 'Contact Person', emergencyPhone: '9123456789', bike: 'Royal Enfield Classic 350', experience: '3to5', ...over,
})
const ride = SAMPLE_RIDES.find((r) => r.id === 'mumbai-mahabaleshwar')!
const dep = ride.departures[0]
const input = (over: Partial<BookingInput> = {}): BookingInput => ({
  userId: 'u1', rideId: ride.id, departureId: dep.id, riders: [rider()], addons: {}, idempotencyKey: 'k1', payment: { mode: 'mock', transactionId: 'MOCK-1' }, ...over,
})
// a fixed-date copy of the ride so tests do not depend on today's date
const fixed = { ...ride, departures: [{ id: 'fx-d1', date: addDays(toISODate(NOW), 20), seatsTotal: 4, reserved: 1 }] }
const fdep = fixed.departures[0]
const finput = (over: Partial<BookingInput> = {}) => input({ rideId: fixed.id, departureId: fdep.id, ...over })

describe('pricing', () => {
  it('computes totals from the ride definition, with fee and GST', () => {
    const q = quote(fixed, 2, {})
    assert.equal(q.base, 2 * fixed.basePrice)
    assert.equal(q.platformFee, Math.round(q.subtotal * 0.025))
    assert.equal(q.total, q.subtotal + q.platformFee + q.gst)
  })
  it('caps add-on quantities and ignores unknown add-ons', () => {
    const r = SAMPLE_RIDES.find((x) => x.id === 'pune-goa-coastal')!
    const q = quote(r, 2, { tee: 99, single: 5, nonsense: 3 })
    assert.equal(q.addons, 2 * 600 + 4500) // tee capped to riders, per-booking add-on capped to 1
  })
})

describe('createBooking', () => {
  it('creates a booking with a unique reference and reduces availability', () => {
    const r = createBooking([fixed], [], finput(), NOW)
    assert.ok(r.ok)
    if (!r.ok) return
    assert.match(r.value.booking.ref, /^BS-[A-Z0-9]{6}$/)
    assert.equal(seatsLeft(fdep, r.value.bookings), 2) // 4 total - 1 reserved - 1 booked
  })
  it('rejects overbooking and reports remaining seats', () => {
    const first = createBooking([fixed], [], finput({ riders: [rider('Asha Rao'), rider('Bhavin Shah')] }), NOW)
    assert.ok(first.ok)
    if (!first.ok) return
    const second = createBooking([fixed], first.value.bookings, finput({ userId: 'u2', idempotencyKey: 'k2', riders: [rider('Chetan Iyer'), rider('Dev Patel')] }), NOW)
    assert.equal(second.ok, false)
    if (!second.ok) assert.equal(second.code, 'sold-out')
  })
  it('is idempotent for the same key (double click) and rejects a second booking for the same departure', () => {
    const a = createBooking([fixed], [], finput(), NOW)
    assert.ok(a.ok)
    if (!a.ok) return
    const again = createBooking([fixed], a.value.bookings, finput(), NOW)
    assert.ok(again.ok)
    if (again.ok) { assert.equal(again.value.reused, true); assert.equal(again.value.bookings.length, 1) }
    const dup = createBooking([fixed], a.value.bookings, finput({ idempotencyKey: 'other' }), NOW)
    assert.equal(dup.ok, false)
    if (!dup.ok) assert.equal(dup.code, 'duplicate')
  })
  it('rejects past or same-day departures, unknown rides and invalid riders', () => {
    const past = { ...fixed, departures: [{ ...fdep, date: addDays(toISODate(NOW), -1) }] }
    const r1 = createBooking([past], [], finput(), NOW)
    assert.equal(r1.ok, false)
    assert.equal(createBooking([fixed], [], finput({ rideId: 'nope' }), NOW).ok, false)
    assert.equal(createBooking([fixed], [], finput({ riders: [rider('X', { age: 15 })] }), NOW).ok, false)
    assert.equal(createBooking([fixed], [], finput({ riders: [] }), NOW).ok, false)
  })
  it('enforces minimum riding experience', () => {
    const hard = SAMPLE_RIDES.find((r) => r.id === 'manali-leh')!
    assert.ok(validateParticipant(rider('Nikhil', { experience: 'lt1' }), hard, true).experience)
    assert.equal(validateParticipant(rider('Nikhil', { experience: '5plus' }), hard, true).experience, undefined)
  })
  it('requires a different emergency contact', () => {
    assert.ok(validateParticipant(rider('Nikhil', { emergencyPhone: '9876543210' }), fixed, true).emergencyPhone)
  })
})

describe('cancellation', () => {
  const book = () => {
    const r = createBooking([fixed], [], finput(), NOW)
    assert.ok(r.ok)
    return (r as Extract<typeof r, { ok: true }>).value.bookings
  }
  it('applies the refund tiers from the ride policy', () => {
    const [b] = book()
    const p = fixed.policy
    assert.equal(cancellationQuote(b, fixed, fdep, NOW).pct, 100) // 20 days out
    const late = addDays(toISODate(NOW), p.partialDays)
    assert.equal(cancellationQuote(b, fixed, { ...fdep, date: late }, NOW).pct, p.partialPct)
    const veryLate = addDays(toISODate(NOW), p.partialDays - 1)
    assert.equal(cancellationQuote(b, fixed, { ...fdep, date: veryLate }, NOW).pct, 0)
  })
  it('releases seats on cancel and blocks double cancel', () => {
    const bookings = book()
    const c = cancelBooking([fixed], bookings, bookings[0].ref, 'u1', NOW)
    assert.ok(c.ok)
    if (!c.ok) return
    assert.equal(seatsLeft(fdep, c.value.bookings), 3)
    assert.equal(cancelBooking([fixed], c.value.bookings, bookings[0].ref, 'u1', NOW).ok, false)
  })
  it('never lets another user cancel or even discover a booking', () => {
    const bookings = book()
    const c = cancelBooking([fixed], bookings, bookings[0].ref, 'intruder', NOW)
    assert.equal(c.ok, false)
    if (!c.ok) assert.equal(c.code, 'not-found')
  })
  it('cannot cancel after departure; status becomes completed', () => {
    const [b] = book()
    const later = Date.parse(addDays(toISODate(NOW), 25) + 'T09:00:00Z')
    assert.equal(cancellationQuote(b, fixed, fdep, later).allowed, false)
    assert.equal(statusOf(b, fdep, later), 'completed')
    assert.equal(statusOf(b, fdep, NOW), 'upcoming')
  })
  it('daysUntil is stable around midnight', () => {
    assert.equal(daysUntil('2026-10-04', Date.parse('2026-10-03T23:59:00Z')), 1)
  })
})

describe('organizer seat management', () => {
  it('cannot reduce capacity below seats already taken', () => {
    const [b] = (createBooking([fixed], [], finput({ riders: [rider('Asha Rao'), rider('Bhavin Shah')] }), NOW) as Extract<ReturnType<typeof createBooking>, { ok: true }>).value.bookings
    const r = setDepartureSeats(fixed, [b], fdep.id, 2)
    assert.equal(r.ok, false) // 1 reserved + 2 booked = 3 taken
    assert.ok(setDepartureSeats(fixed, [b], fdep.id, 3).ok)
  })
})

describe('store: atomic booking and authorization', () => {
  beforeEach(() => {
    useBookingStore.getState().reset()
    useStore.setState({ session: 'neelrides' })
  })
  const target = SAMPLE_RIDES.find((r) => r.id === 'harishchandragad-offroad')!.departures[0]
  const sin = (over: Partial<BookingInput> = {}): BookingInput => ({
    userId: 'neelrides', rideId: 'harishchandragad-offroad', departureId: target.id, riders: [rider('Neel', { experience: '3to5' })], addons: {}, idempotencyKey: 'store-1', payment: { mode: 'mock', transactionId: 'MOCK-S' }, ...over,
  })
  it('refuses to book as someone else or when signed out', () => {
    assert.equal(useBookingStore.getState().book(sin({ userId: 'someone-else' })).ok, false)
    useStore.setState({ session: null })
    assert.equal(useBookingStore.getState().book(sin()).ok, false)
  })
  it('two rapid submissions with the same key produce one booking', () => {
    const before = useBookingStore.getState().bookings.length
    const a = useBookingStore.getState().book(sin())
    const b = useBookingStore.getState().book(sin())
    assert.ok(a.ok && b.ok)
    assert.equal(useBookingStore.getState().bookings.length, before + 1)
  })
  it('prevents overbooking across users until the departure is full', () => {
    const left = seatsLeft(target, useBookingStore.getState().bookings)
    for (let i = 0; i < left; i++) {
      useStore.setState({ session: `u${i}` })
      const r = useBookingStore.getState().book(sin({ userId: `u${i}`, idempotencyKey: `k${i}`, riders: [rider(`Rider Number ${i}`)] }))
      assert.ok(r.ok, `booking ${i} should succeed`)
    }
    useStore.setState({ session: 'late' })
    const r = useBookingStore.getState().book(sin({ userId: 'late', idempotencyKey: 'late' }))
    assert.equal(r.ok, false)
    assert.equal(seatsLeft(target, useBookingStore.getState().bookings), 0)
  })
  it('only the owner can manage a custom ride', () => {
    const st = useBookingStore.getState()
    assert.ok(st.createOrganizer({ name: 'My Tours', description: 'd', yearsExperience: 1, base: 'Pune' }).ok)
    const mine = { ...SAMPLE_RIDES[2], id: 'custom-1', title: 'Mine', sample: false, departures: [{ id: 'c-d1', date: addDays(toISODate(Date.now()), 30), seatsTotal: 5, reserved: 0 }] }
    assert.ok(useBookingStore.getState().saveRide(mine).ok)
    useStore.setState({ session: 'intruder' })
    assert.equal(useBookingStore.getState().cancelRide('custom-1').ok, false)
    assert.equal(useBookingStore.getState().setSeats('custom-1', 'c-d1', 9).ok, false)
    assert.equal(useBookingStore.getState().saveRide({ ...mine, title: 'Hijack' }).ok, false)
  })
})

