// Booking rules as pure functions. No React, no storage, no clock access (callers pass `now`).
// In a production build these run on the server inside a database transaction; here they are called
// from a single synchronous state update, which gives the same all-or-nothing behaviour in the prototype.
import type { Booking, BookingInput, DisplayStatus, ExperienceId, Departure, Participant, Quote, Result, Ride } from './types.ts'

export const PLATFORM_FEE_PCT = 2.5 // sample rate
export const GST_PCT = 5 // sample rate
export const MAX_RIDERS_PER_BOOKING = 6

export const EXPERIENCE: { id: ExperienceId; label: string; rank: number }[] = [
  { id: 'new', label: 'Just started', rank: 0 },
  { id: 'lt1', label: 'Under 1 year', rank: 1 },
  { id: '1to3', label: '1–3 years', rank: 2 },
  { id: '3to5', label: '3–5 years', rank: 3 },
  { id: '5plus', label: '5+ years', rank: 4 },
]
export const experienceLabel = (id: ExperienceId) => EXPERIENCE.find((e) => e.id === id)?.label ?? id
const rank = (id: ExperienceId) => EXPERIENCE.find((e) => e.id === id)?.rank ?? 0

/* ---------- dates ---------- */
export const toISODate = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const dayMs = 86_400_000
/** Whole days from `now` (UTC date) to a YYYY-MM-DD departure date. Negative when in the past. */
export function daysUntil(date: string, now: number) {
  return Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(toISODate(now) + 'T00:00:00Z')) / dayMs)
}
export const isPastDeparture = (dep: Departure, now: number) => daysUntil(dep.date, now) < 0
export function addDays(date: string, n: number) {
  return toISODate(Date.parse(date + 'T00:00:00Z') + n * dayMs)
}

/* ---------- availability ---------- */
export function seatsBooked(bookings: Booking[], departureId: string) {
  return bookings.filter((b) => b.departureId === departureId && b.status === 'confirmed').reduce((n, b) => n + b.riders.length, 0)
}
export function seatsLeft(dep: Departure, bookings: Booking[]) {
  return Math.max(0, dep.seatsTotal - dep.reserved - seatsBooked(bookings, dep.id))
}
export function findDeparture(ride: Ride, departureId: string) {
  return ride.departures.find((d) => d.id === departureId)
}

/* ---------- pricing (always recomputed from the ride definition, never from client totals) ---------- */
export function quote(ride: Ride, riders: number, addons: Record<string, number>): Quote {
  const perRider = ride.basePrice
  const base = perRider * riders
  const addonLines = ride.addons
    .map((a) => {
      const qty = Math.max(0, Math.floor(addons[a.id] ?? 0))
      const capped = a.unit === 'rider' ? Math.min(qty, riders) : Math.min(qty, 1)
      return { label: `${a.name}${capped > 1 ? ` × ${capped}` : ''}`, amount: a.price * capped }
    })
    .filter((l) => l.amount > 0)
  const addonsTotal = addonLines.reduce((n, l) => n + l.amount, 0)
  const subtotal = base + addonsTotal
  const platformFee = Math.round((subtotal * PLATFORM_FEE_PCT) / 100)
  const gst = Math.round(((subtotal + platformFee) * GST_PCT) / 100)
  return { riders, perRider, base, addonLines, addons: addonsTotal, subtotal, platformFee, gst, total: subtotal + platformFee + gst }
}

/* ---------- validation ---------- */
const PHONE = /^(\+91[\s-]?)?[6-9]\d{9}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export function validateParticipant(p: Participant, ride: Ride, lead: boolean): Record<string, string> {
  const e: Record<string, string> = {}
  if (p.fullName.trim().length < 2) e.fullName = 'Enter the rider’s full name.'
  if (!Number.isFinite(p.age) || p.age < 18 || p.age > 75) e.age = 'Riders must be 18–75 years old.'
  if (!PHONE.test(p.phone.replace(/\s/g, ''))) e.phone = 'Enter a valid 10-digit mobile number.'
  if (lead && !EMAIL.test(p.email ?? '')) e.email = 'Enter a valid email address.'
  if (p.emergencyName.trim().length < 2) e.emergencyName = 'Emergency contact name is required.'
  if (!PHONE.test(p.emergencyPhone.replace(/\s/g, ''))) e.emergencyPhone = 'Enter a valid emergency number.'
  else if (p.emergencyPhone.replace(/\D/g, '').slice(-10) === p.phone.replace(/\D/g, '').slice(-10)) e.emergencyPhone = 'Emergency contact must be a different person.'
  if (p.bike.trim().length < 2) e.bike = 'Tell us which motorcycle this rider will use.'
  if (rank(p.experience) < rank(ride.minExperience)) e.experience = `This ride needs at least “${experienceLabel(ride.minExperience)}” of riding experience.`
  return e
}

/* ---------- create booking ---------- */
export function newRef(taken: Set<string>, rand: () => number = Math.random) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  for (let i = 0; i < 50; i++) {
    let s = 'BS-'
    for (let k = 0; k < 6; k++) s += alphabet[Math.floor(rand() * alphabet.length)]
    if (!taken.has(s)) return s
  }
  throw new Error('could not generate a unique reference')
}

/**
 * Validates and creates a booking against the current list of bookings. Returns the new booking list.
 * Rules enforced here (and nowhere in the UI alone): ride + departure exist and are open, not in the past,
 * rider count, per-participant validation, idempotency (same key -> same booking), one active booking per
 * user per departure, and seat availability computed from every confirmed booking.
 */
export function createBooking(rides: Ride[], bookings: Booking[], input: BookingInput, now: number, rand?: () => number): Result<{ booking: Booking; bookings: Booking[]; reused: boolean }> {
  const dup = bookings.find((b) => b.idempotencyKey === input.idempotencyKey && b.userId === input.userId)
  if (dup) return { ok: true, value: { booking: dup, bookings, reused: true } }

  const ride = rides.find((r) => r.id === input.rideId)
  if (!ride || ride.status !== 'active') return { ok: false, code: 'ride-unavailable', error: 'This ride is no longer available.' }
  const dep = findDeparture(ride, input.departureId)
  if (!dep) return { ok: false, code: 'departure-missing', error: 'That departure date does not exist.' }
  if (daysUntil(dep.date, now) < 1) return { ok: false, code: 'departure-closed', error: 'Bookings for this departure are closed.' }
  const n = input.riders.length
  if (n < 1 || n > Math.min(ride.maxPerBooking, MAX_RIDERS_PER_BOOKING)) return { ok: false, code: 'rider-count', error: `You can book 1–${Math.min(ride.maxPerBooking, MAX_RIDERS_PER_BOOKING)} riders at a time.` }
  for (let i = 0; i < n; i++) {
    const errs = validateParticipant(input.riders[i], ride, i === 0)
    if (Object.keys(errs).length) return { ok: false, code: 'rider-invalid', error: `Rider ${i + 1}: ${Object.values(errs)[0]}` }
  }
  if (bookings.some((b) => b.userId === input.userId && b.departureId === dep.id && b.status === 'confirmed'))
    return { ok: false, code: 'duplicate', error: 'You already have a booking for this departure. Open My Bookings to manage it.' }
  const left = seatsLeft(dep, bookings)
  if (n > left) return { ok: false, code: 'sold-out', error: left === 0 ? 'Sorry, this departure just sold out.' : `Only ${left} seat${left === 1 ? '' : 's'} left on this departure.` }

  const q = quote(ride, n, input.addons)
  const ref = newRef(new Set(bookings.map((b) => b.ref)), rand)
  const booking: Booking = {
    ref, idempotencyKey: input.idempotencyKey, userId: input.userId, rideId: ride.id, departureId: dep.id,
    riders: input.riders, addons: input.addons, quote: q, status: 'confirmed',
    payment: { mode: 'mock', status: 'mock-paid', transactionId: input.payment.transactionId }, createdAt: now,
  }
  return { ok: true, value: { booking, bookings: [booking, ...bookings], reused: false } }
}

/* ---------- cancellation ---------- */
export function statusOf(b: Booking, dep: Departure | undefined, now: number): DisplayStatus {
  if (b.status === 'cancelled') return 'cancelled'
  return dep && isPastDeparture(dep, now) ? 'completed' : 'upcoming'
}

export function cancellationQuote(b: Booking, ride: Ride, dep: Departure, now: number): { allowed: boolean; pct: number; refund: number; daysLeft: number; reason?: string } {
  const daysLeft = daysUntil(dep.date, now)
  if (b.status === 'cancelled') return { allowed: false, pct: 0, refund: 0, daysLeft, reason: 'This booking is already cancelled.' }
  if (daysLeft < 0) return { allowed: false, pct: 0, refund: 0, daysLeft, reason: 'This ride has already departed.' }
  const p = ride.policy
  const pct = daysLeft >= p.fullRefundDays ? 100 : daysLeft >= p.partialDays ? p.partialPct : 0
  return { allowed: true, pct, refund: Math.round((b.quote.total * pct) / 100), daysLeft }
}

export function cancelBooking(rides: Ride[], bookings: Booking[], ref: string, userId: string, now: number, by: 'rider' | 'organizer' = 'rider'): Result<{ bookings: Booking[]; booking: Booking }> {
  const b = bookings.find((x) => x.ref === ref)
  // Not found and not-yours are indistinguishable on purpose: users cannot probe other people's references.
  if (!b || (by === 'rider' && b.userId !== userId)) return { ok: false, code: 'not-found', error: 'Booking not found.' }
  const ride = rides.find((r) => r.id === b.rideId)
  const dep = ride && findDeparture(ride, b.departureId)
  if (!ride || !dep) return { ok: false, code: 'not-found', error: 'Booking not found.' }
  const cq = by === 'organizer' ? { allowed: b.status === 'confirmed', pct: 100, refund: b.quote.total, daysLeft: 0 } : cancellationQuote(b, ride, dep, now)
  if (!cq.allowed) return { ok: false, code: 'not-cancellable', error: ('reason' in cq && cq.reason) || 'This booking cannot be cancelled.' }
  const updated: Booking = {
    ...b, status: 'cancelled', cancelledAt: now, cancelReason: by, refund: { pct: cq.pct, amount: cq.refund },
    payment: { ...b.payment, status: cq.pct === 100 ? 'mock-refunded' : cq.pct === 0 ? b.payment.status : 'mock-partially-refunded' },
  }
  return { ok: true, value: { booking: updated, bookings: bookings.map((x) => (x.ref === ref ? updated : x)) } }
}

/* ---------- organizer seat management ---------- */
export function setDepartureSeats(ride: Ride, bookings: Booking[], departureId: string, seatsTotal: number): Result<Ride> {
  const dep = findDeparture(ride, departureId)
  if (!dep) return { ok: false, code: 'departure-missing', error: 'Departure not found.' }
  if (!Number.isInteger(seatsTotal) || seatsTotal < 1 || seatsTotal > 60) return { ok: false, code: 'bad-capacity', error: 'Capacity must be between 1 and 60.' }
  const taken = dep.reserved + seatsBooked(bookings, dep.id)
  if (seatsTotal < taken) return { ok: false, code: 'below-booked', error: `${taken} seats are already taken, so capacity cannot go below ${taken}.` }
  return { ok: true, value: { ...ride, departures: ride.departures.map((d) => (d.id === departureId ? { ...d, seatsTotal } : d)) } }
}

/* ---------- search ---------- */
export const nextDeparture = (ride: Ride, now: number) =>
  [...ride.departures].filter((d) => daysUntil(d.date, now) >= 1).sort((a, b) => a.date.localeCompare(b.date))[0]
