// Pure mapping between Book Rides database rows and the app's types. No I/O.
import type { Booking, Departure, Organizer, Ride } from './types.ts'

type Row = Record<string, unknown>

export const ORGANIZER_SELECT = 'id, owner_id, name, description, years_experience, base, contact, verified_at, verification_requested_at'
export const TOUR_SELECT =
  'id, organizer_id, owner_id, title, destination, start_from, stops, categories, km, days, difficulty, base_price, solo_friendly, group_bookings, max_per_booking, min_experience, description, experience_note, bike_types, roads, season, inclusions, exclusions, gear, safety, itinerary, addons, policy, images, status, departures:tour_departures(id, starts_on, seats_total, seats_booked)'
export const BOOKING_SELECT = 'id, ref, user_id, tour_id, departure_id, riders, addons, quote, status, payment, idempotency_key, created_at, cancelled_at, cancel_reason, refund'

export function toOrganizer(r: Row): Organizer {
  return {
    id: String(r.id), ownerId: String(r.owner_id), name: String(r.name), description: String(r.description ?? ''),
    yearsExperience: Number(r.years_experience ?? 0), base: String(r.base ?? ''), contact: (r.contact as string) || undefined,
    verifiedAt: (r.verified_at as string) ?? null, verificationRequestedAt: (r.verification_requested_at as string) ?? null,
  }
}

export function toDeparture(r: Row): Departure {
  return { id: String(r.id), date: String(r.starts_on), seatsTotal: Number(r.seats_total), booked: Number(r.seats_booked ?? 0) }
}

export function toRide(r: Row): Ride {
  const deps = Array.isArray(r.departures) ? (r.departures as Row[]).map(toDeparture).sort((a, b) => a.date.localeCompare(b.date)) : []
  return {
    id: String(r.id), organizerId: String(r.organizer_id), ownerId: String(r.owner_id),
    title: String(r.title), destination: String(r.destination), from: String(r.start_from),
    stops: (r.stops as Ride['stops']) ?? [], categories: (r.categories as Ride['categories']) ?? [],
    km: Number(r.km), days: Number(r.days), difficulty: r.difficulty as Ride['difficulty'], basePrice: Number(r.base_price),
    soloFriendly: Boolean(r.solo_friendly), groupBookings: Boolean(r.group_bookings), maxPerBooking: Number(r.max_per_booking),
    minExperience: r.min_experience as Ride['minExperience'], description: String(r.description ?? ''), experienceNote: String(r.experience_note ?? ''),
    bikeTypes: String(r.bike_types ?? ''), roads: String(r.roads ?? ''), season: String(r.season ?? ''),
    inclusions: (r.inclusions as string[]) ?? [], exclusions: (r.exclusions as string[]) ?? [], gear: (r.gear as string[]) ?? [], safety: (r.safety as string[]) ?? [],
    itinerary: (r.itinerary as Ride['itinerary']) ?? [], addons: (r.addons as Ride['addons']) ?? [], policy: r.policy as Ride['policy'],
    images: (r.images as string[]) ?? [], departures: deps, status: r.status as Ride['status'],
  }
}

/** The tour columns an organizer may write (ids, owner, status and seat counts are set by the backend). */
export function rideToRow(r: Ride) {
  return {
    title: r.title, destination: r.destination, start_from: r.from, stops: r.stops, categories: r.categories, km: Math.round(r.km), days: r.days,
    difficulty: r.difficulty, base_price: Math.round(r.basePrice), solo_friendly: r.soloFriendly, group_bookings: r.groupBookings,
    max_per_booking: r.maxPerBooking, min_experience: r.minExperience, description: r.description, experience_note: r.experienceNote,
    bike_types: r.bikeTypes, roads: r.roads, season: r.season, inclusions: r.inclusions, exclusions: r.exclusions, gear: r.gear, safety: r.safety,
    itinerary: r.itinerary, addons: r.addons, policy: r.policy, images: r.images,
  }
}

const ms = (v: unknown) => (v ? Date.parse(String(v)) : undefined)

export function toBooking(r: Row): Booking {
  return {
    ref: String(r.ref), idempotencyKey: String(r.idempotency_key), userId: String(r.user_id), rideId: String(r.tour_id), departureId: String(r.departure_id),
    riders: (r.riders as Booking['riders']) ?? [], addons: (r.addons as Booking['addons']) ?? {}, quote: r.quote as Booking['quote'],
    status: r.status as Booking['status'], payment: r.payment as Booking['payment'], createdAt: ms(r.created_at) ?? 0,
    cancelledAt: ms(r.cancelled_at), cancelReason: (r.cancel_reason as Booking['cancelReason']) ?? undefined, refund: (r.refund as Booking['refund']) ?? undefined,
  }
}

/**
 * Departure changes for an edited tour: which rows to add, which capacities to change, which to remove.
 * Existing departures are matched by id; the backend rejects removing one that has bookings or shrinking below seats taken.
 */
export function departureDiff(before: Departure[], after: { id: string; date: string; seatsTotal: number }[]) {
  const known = new Map(before.map((d) => [d.id, d]))
  // A departure's date can't be edited in place; a moved date is a removal plus a new departure.
  const kept = after.filter((d) => known.get(d.id)?.date === d.date)
  return {
    add: after.filter((d) => !kept.includes(d)).map((d) => ({ starts_on: d.date, seats_total: d.seatsTotal })),
    resize: kept.filter((d) => known.get(d.id)!.seatsTotal !== d.seatsTotal).map((d) => ({ id: d.id, seats_total: d.seatsTotal })),
    remove: before.filter((d) => !kept.some((x) => x.id === d.id)).map((d) => d.id),
  }
}
