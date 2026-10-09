// Ride log backend calls. Row level security (supabase/migrations/*_rides.sql) decides who sees which ride.
import { friendlyError, supabase } from '../backend/supabase'
import type { Ride } from '../data/types'
import { RIDE_SELECT, toRide, toRow } from './map'

const fail = (e: { message?: string; code?: string }, fallback: string): never => {
  throw new Error(friendlyError(e, fallback))
}

/** Rides of one rider that the signed-in rider is allowed to see (all of them for yourself). */
export async function fetchRides(userId: string): Promise<Ride[]> {
  const { data, error } = await supabase.from('rides').select(RIDE_SELECT).eq('user_id', userId).order('ridden_on', { ascending: false }).order('created_at', { ascending: false }).limit(1000)
  if (error) fail(error, 'Couldn’t load rides.')
  return (data ?? []).map((r) => toRide(r as Record<string, unknown>))
}

export async function logRide(input: Parameters<typeof toRow>[0]): Promise<Ride> {
  const { data, error } = await supabase.from('rides').insert(toRow(input)).select(RIDE_SELECT).single()
  if (error || !data) fail(error ?? {}, 'Couldn’t save your ride. Try again.')
  return toRide(data as Record<string, unknown>)
}

export async function deleteRide(id: string) {
  const { data, error } = await supabase.from('rides').delete().eq('id', id).select('id')
  if (error) fail(error, 'Couldn’t delete the ride.')
  if (!data?.length) throw new Error('You can only delete your own rides.')
}

/** Uploads rides that were logged on this device before the ride log moved to the backend. */
export async function uploadDeviceRides(rides: Ride[]): Promise<{ from: string; to: Ride }[]> {
  if (!rides.length) return []
  const { data, error } = await supabase.from('rides').insert(rides.map(toRow)).select(RIDE_SELECT)
  if (error || !data) fail(error ?? {}, 'Couldn’t upload rides from this device.')
  // Inserted rows come back in insert order.
  return data!.map((r, i) => ({ from: rides[i].id, to: toRide(r as Record<string, unknown>) }))
}
