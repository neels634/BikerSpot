// Pure helpers for the ride log: row <-> app mapping and recognising rides that only exist on this device.
import type { Ride, Verification } from '../data/types.ts'

export const RIDE_SELECT = 'id, route_id, title, ridden_on, km, hours, bike_id, verification, completed, visibility, notes'

type Row = Record<string, unknown>

export function toRide(r: Row): Ride {
  return {
    id: String(r.id),
    routeId: (r.route_id as string | null) ?? undefined,
    title: String(r.title),
    // Rides are stored by calendar day; the app keeps ISO timestamps at UTC midnight as before.
    date: `${String(r.ridden_on)}T00:00:00.000Z`,
    km: Number(r.km),
    hours: r.hours == null ? undefined : Number(r.hours),
    bikeId: (r.bike_id as string | null) ?? undefined,
    verification: r.verification as Verification,
    completed: Boolean(r.completed),
    visibility: r.visibility as Ride['visibility'],
    notes: (r.notes as string) || undefined,
  }
}

/** The columns the app may write. Verification is never sent: the backend decides it. */
export function toRow(r: Pick<Ride, 'title' | 'date' | 'km' | 'visibility'> & Partial<Pick<Ride, 'routeId' | 'hours' | 'bikeId' | 'completed' | 'notes'>>) {
  return {
    route_id: r.routeId ?? null,
    title: r.title.trim().slice(0, 80),
    ridden_on: r.date.slice(0, 10),
    km: Math.round(r.km * 10) / 10,
    hours: r.hours ?? null,
    bike_id: r.bikeId ?? null,
    completed: r.completed ?? true,
    visibility: r.visibility,
    notes: (r.notes ?? '').slice(0, 1000),
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Rides logged before the ride log moved to the backend have short local ids and still need uploading. */
export const isDeviceOnly = (r: Ride) => !UUID.test(r.id)

export function validateRide(input: { km: number; date: string; routeKm?: number; today: string }) {
  if (!input.km || input.km <= 0) return 'Enter the distance you rode.'
  if (input.km > 5000) return 'That distance looks too long for one ride.'
  if (input.routeKm && input.km > input.routeKm * 3) return `That looks implausible for this route (${input.routeKm} km).`
  if (!input.date) return 'Pick the date you rode.'
  if (input.date > input.today) return 'Ride date cannot be in the future.'
  return null
}
