// Booking rules as pure functions for the UI (previews, form validation, status). No React, no storage, no clock
// access (callers pass `now`). The backend's create_booking / cancel_booking (supabase/migrations/*_book_rides.sql)
// enforce the same rules authoritatively — keep quote() and the refund tiers in step with them.
import type { Booking, DisplayStatus, ExperienceId, Departure, Participant, Quote, Ride } from './types.ts'

export const PLATFORM_FEE_PCT = 2.5 // must match create_booking in the book_rides migration
export const GST_PCT = 5 // must match create_booking in the book_rides migration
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

/* ---------- availability (seat counts come from the backend) ---------- */
export function seatsLeft(dep: Departure) {
  return Math.max(0, dep.seatsTotal - dep.booked)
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

/* ---------- search ---------- */
export const nextDeparture = (ride: Ride, now: number) =>
  [...ride.departures].filter((d) => daysUntil(d.date, now) >= 1).sort((a, b) => a.date.localeCompare(b.date))[0]
