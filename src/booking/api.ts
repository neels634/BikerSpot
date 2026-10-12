// Book Rides backend calls. Rules (prices, seats, refunds, who may see what) are enforced by the database:
// see supabase/migrations/*_book_rides.sql. Functions throw Errors with rider-friendly messages.
import { friendlyError, supabase } from '../backend/supabase'
import { BOOKING_SELECT, ORGANIZER_SELECT, TOUR_SELECT, departureDiff, rideToRow, toBooking, toOrganizer, toRide } from './map'
import type { Booking, BookingInput, Organizer, Ride } from './types'

type DbError = { message?: string; code?: string; details?: string } | null

function explain(e: DbError, fallback: string): string {
  if (!e) return fallback
  if (e.code === 'P0001' && e.message) return e.message // raised by our own functions/triggers with a ready message
  const m = `${e.message ?? ''} ${e.details ?? ''}`
  if (e.code === '23503' && /tour_departures|departure/.test(m)) return 'A departure with bookings can’t be removed. Cancel the ride instead.'
  if (e.code === '23514' && /seats_not_below_booked/.test(m)) return 'Capacity can’t go below the seats already booked.'
  if (e.code === '23505' && /organizers_owner_id/.test(m)) return 'You already have an organizer profile.'
  if (e.code === '23505' && /starts_on/.test(m)) return 'Two departures can’t share the same date.'
  if (e.code === '23514') return 'Some details are outside the allowed range. Check the form and try again.'
  return friendlyError(e, fallback)
}

function must<T>(res: { data: T; error: DbError }, fallback: string): NonNullable<T> {
  if (res.error || res.data == null) throw new Error(explain(res.error, fallback))
  return res.data
}

/* ---------- marketplace ---------- */

export async function fetchMarket(): Promise<{ rides: Ride[]; organizers: Organizer[] }> {
  const [tours, orgs] = await Promise.all([
    supabase.from('tours').select(TOUR_SELECT).order('created_at', { ascending: false }).limit(500),
    supabase.from('organizers').select(ORGANIZER_SELECT).limit(500),
  ])
  return {
    rides: must(tours, 'Couldn’t load rides.').map((r) => toRide(r as Record<string, unknown>)),
    organizers: must(orgs, 'Couldn’t load organizers.').map((r) => toOrganizer(r as Record<string, unknown>)),
  }
}

export async function fetchRide(id: string): Promise<Ride | null> {
  const { data, error } = await supabase.from('tours').select(TOUR_SELECT).eq('id', id).maybeSingle()
  if (error) throw new Error(explain(error, 'Couldn’t load this ride.'))
  return data ? toRide(data as Record<string, unknown>) : null
}

/* ---------- bookings ---------- */

/** Bookings the signed-in rider can see: their own, plus bookings on tours they organize (RLS decides). */
export async function fetchBookings(): Promise<Booking[]> {
  const rows = must(await supabase.from('bookings').select(BOOKING_SELECT).order('created_at', { ascending: false }).limit(1000), 'Couldn’t load bookings.')
  return rows.map((r) => toBooking(r as Record<string, unknown>))
}

export async function createBooking(input: BookingInput): Promise<Booking> {
  const row = must(
    await supabase.rpc('create_booking', {
      p_departure: input.departureId, p_riders: input.riders, p_addons: input.addons,
      p_idempotency_key: input.idempotencyKey, p_payment_ref: input.payment.transactionId,
    }),
    'Couldn’t confirm the booking. Try again.',
  )
  return toBooking(row as Record<string, unknown>)
}

export async function cancelBooking(ref: string): Promise<Booking> {
  return toBooking(must(await supabase.rpc('cancel_booking', { p_ref: ref }), 'Couldn’t cancel the booking.') as Record<string, unknown>)
}

/* ---------- organizers ---------- */

type OrgFields = Pick<Organizer, 'name' | 'description' | 'yearsExperience' | 'base'> & { contact?: string }
const orgRow = (o: Partial<OrgFields>) => ({
  ...(o.name !== undefined && { name: o.name.trim() }), ...(o.description !== undefined && { description: o.description.trim() }),
  ...(o.yearsExperience !== undefined && { years_experience: Math.round(o.yearsExperience) }), ...(o.base !== undefined && { base: o.base.trim() }),
  ...(o.contact !== undefined && { contact: o.contact.trim() }),
})

export async function createOrganizer(o: OrgFields): Promise<Organizer> {
  return toOrganizer(must(await supabase.from('organizers').insert(orgRow(o)).select(ORGANIZER_SELECT).single(), 'Couldn’t create the organizer profile.') as Record<string, unknown>)
}

/** Asks BikerSpot to check this organizer; an admin approves it in the Supabase dashboard. */
export async function requestVerification(): Promise<string> {
  return must(await supabase.rpc('request_organizer_verification'), 'Couldn’t send the request. Try again.') as string
}

export async function updateOrganizer(id: string, patch: Partial<OrgFields>): Promise<Organizer> {
  return toOrganizer(must(await supabase.from('organizers').update(orgRow(patch)).eq('id', id).select(ORGANIZER_SELECT).single(), 'Couldn’t save the profile.') as Record<string, unknown>)
}

/* ---------- tours ---------- */

/**
 * Creates or updates a tour and its departures. Not one transaction: if a departure step fails (e.g. it has
 * bookings) the tour details are already saved and the error says which part failed; the database never lets
 * a step break a booking.
 */
export async function saveTour(ride: Ride, existing: Ride | undefined): Promise<Ride> {
  let id = existing?.id
  if (existing) {
    must(await supabase.from('tours').update(rideToRow(ride)).eq('id', existing.id).select('id').single(), 'Couldn’t save the ride.')
  } else {
    id = must(await supabase.from('tours').insert({ ...rideToRow(ride), organizer_id: ride.organizerId }).select('id').single(), 'Couldn’t create the ride.').id as string
  }
  const diff = departureDiff(existing?.departures ?? [], ride.departures)
  for (const depId of diff.remove) {
    const r = await supabase.from('tour_departures').delete().eq('id', depId)
    if (r.error) throw new Error(explain(r.error, 'Couldn’t remove a departure.'))
  }
  for (const d of diff.resize) {
    const r = await supabase.from('tour_departures').update({ seats_total: d.seats_total }).eq('id', d.id)
    if (r.error) throw new Error(explain(r.error, 'Couldn’t change a departure’s capacity.'))
  }
  if (diff.add.length) {
    const r = await supabase.from('tour_departures').insert(diff.add.map((d) => ({ ...d, tour_id: id })))
    if (r.error) throw new Error(explain(r.error, 'Couldn’t add the departure dates.'))
  }
  const saved = await fetchRide(id!)
  if (!saved) throw new Error('Saved, but couldn’t reload the ride.')
  return saved
}

export async function setSeats(departureId: string, seats: number) {
  const r = await supabase.from('tour_departures').update({ seats_total: seats }).eq('id', departureId).select('id')
  if (r.error) throw new Error(explain(r.error, 'Couldn’t change the capacity.'))
  if (!r.data?.length) throw new Error('You can only manage your own rides.')
}

export async function cancelTour(id: string): Promise<number> {
  return Number(must(await supabase.rpc('cancel_tour', { p_tour: id }), 'Couldn’t cancel the ride.'))
}
