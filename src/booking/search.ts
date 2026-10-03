// Ride search / filter / sort as a pure function so it can be tested without the UI.
import { daysUntil, nextDeparture, seatsLeft } from './service.ts'
import type { Booking, CategoryId, Departure, Difficulty, Ride } from './types.ts'

export interface Filters {
  q: string // destination (matches destination, title, any stop)
  from: string
  date: string // YYYY-MM-DD: show rides with a departure on/after this date
  riders: number // seats needed
  cats: CategoryId[]
  duration: '' | 'short' | 'mid' | 'long' // 1-2, 3-5, 6+ days
  min: number | null
  max: number | null
  dist: '' | 's' | 'm' | 'l' // <400, 400-900, 900+ km
  diffs: Difficulty[]
  group: '' | 'solo' | 'group'
  org: string
  open: boolean // only rides that still have seats
  sort: 'recommended' | 'price-asc' | 'price-desc' | 'duration' | 'rating'
}

export const emptyFilters: Filters = { q: '', from: '', date: '', riders: 1, cats: [], duration: '', min: null, max: null, dist: '', diffs: [], group: '', org: '', open: false, sort: 'recommended' }

export const DURATIONS = { short: [1, 2], mid: [3, 5], long: [6, 99] } as const
export const DISTANCES = { s: [0, 399], m: [400, 899], l: [900, 99999] } as const

const norm = (s: string) => s.trim().toLowerCase()

/** Departures that satisfy the date + seat requirements (what the rider could actually book). */
export function matchingDepartures(ride: Ride, f: Filters, bookings: Booking[], now: number): Departure[] {
  return ride.departures.filter((d) => {
    if (daysUntil(d.date, now) < 1) return false
    if (f.date && d.date < f.date) return false
    // Sold-out rides stay visible (and are labelled) unless the rider asks for open seats or needs a group.
    const need = f.open || f.riders > 1 ? Math.max(1, f.riders) : 0
    return seatsLeft(d, bookings) >= need
  })
}

export function filterRides(rides: Ride[], f: Filters, bookings: Booking[], now: number): Ride[] {
  const out = rides.filter((r) => {
    if (r.status !== 'active') return false
    if (f.q) {
      const hay = norm([r.destination, r.title, ...r.stops.map((s) => s.name)].join(' '))
      if (!hay.includes(norm(f.q))) return false
    }
    if (f.from && !norm(r.from).includes(norm(f.from))) return false
    if (f.cats.length && !f.cats.some((c) => r.categories.includes(c))) return false
    if (f.duration) { const [a, b] = DURATIONS[f.duration]; if (r.days < a || r.days > b) return false }
    if (f.min !== null && r.basePrice < f.min) return false
    if (f.max !== null && r.basePrice > f.max) return false
    if (f.dist) { const [a, b] = DISTANCES[f.dist]; if (r.km < a || r.km > b) return false }
    if (f.diffs.length && !f.diffs.includes(r.difficulty)) return false
    if (f.group === 'solo' && !r.soloFriendly) return false
    if (f.group === 'group' && !r.groupBookings) return false
    if (f.org && r.organizerId !== f.org) return false
    if (f.riders > r.maxPerBooking) return false
    const deps = matchingDepartures(r, f, bookings, now)
    if (!deps.length) return false
    return true
  })
  const rating = (r: Ride) => r.rating?.avg ?? -1
  const first = (r: Ride) => nextDeparture(r, now)?.date ?? '9999'
  switch (f.sort) {
    case 'price-asc': return [...out].sort((a, b) => a.basePrice - b.basePrice)
    case 'price-desc': return [...out].sort((a, b) => b.basePrice - a.basePrice)
    case 'duration': return [...out].sort((a, b) => a.days - b.days || a.km - b.km)
    case 'rating': return [...out].sort((a, b) => rating(b) - rating(a) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0))
    default: // recommended: well-rated first, then soonest departure
      return [...out].sort((a, b) => rating(b) * Math.log(2 + (b.rating?.count ?? 0)) - rating(a) * Math.log(2 + (a.rating?.count ?? 0)) || first(a).localeCompare(first(b)))
  }
}

export function filtersFromParams(p: URLSearchParams): Filters {
  const num = (k: string) => (p.get(k) && Number.isFinite(Number(p.get(k))) ? Number(p.get(k)) : null)
  const list = <T extends string>(k: string) => (p.get(k) ? (p.get(k)!.split(',').filter(Boolean) as T[]) : [])
  const sort = p.get('sort') as Filters['sort'] | null
  return {
    q: p.get('q') ?? '', from: p.get('from') ?? '', date: p.get('date') ?? '',
    riders: Math.min(6, Math.max(1, Math.floor(num('riders') ?? 1))),
    cats: list<CategoryId>('cat'), duration: (p.get('dur') as Filters['duration']) ?? '', min: num('min'), max: num('max'),
    dist: (p.get('dist') as Filters['dist']) ?? '', diffs: list<Difficulty>('diff'), group: (p.get('group') as Filters['group']) ?? '',
    org: p.get('org') ?? '', open: p.get('open') === '1',
    sort: sort && ['recommended', 'price-asc', 'price-desc', 'duration', 'rating'].includes(sort) ? sort : 'recommended',
  }
}

export function filtersToParams(f: Filters): URLSearchParams {
  const p = new URLSearchParams()
  const set = (k: string, v: string | number | null | undefined) => { if (v !== '' && v !== null && v !== undefined) p.set(k, String(v)) }
  set('q', f.q); set('from', f.from); set('date', f.date)
  if (f.riders > 1) set('riders', f.riders)
  if (f.cats.length) set('cat', f.cats.join(','))
  set('dur', f.duration); set('min', f.min); set('max', f.max); set('dist', f.dist)
  if (f.diffs.length) set('diff', f.diffs.join(','))
  set('group', f.group); set('org', f.org)
  if (f.open) set('open', '1')
  if (f.sort !== 'recommended') set('sort', f.sort)
  return p
}

/** True when anything other than sort is set, i.e. the rider is searching rather than browsing. */
export const isSearching = (f: Filters) => filtersToParams({ ...f, sort: 'recommended' }).toString() !== ''
export type { CategoryId }
