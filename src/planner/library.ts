// Route library: the 1,000 curated motorcycle routes from Pune, Mumbai and Nashik (BikerSpot route CSV).
// Pure logic: no React, no storage. Route definitions (stop order, theme, difficulty label, season) come from the CSV;
// distances and times are derived from the routed road matrix (data/library/legs.ts) so there is one source of truth.
import { destById } from '../data/destinations.ts'
import { PLACE_META, type PlaceConfidence } from '../data/library/places.ts'
import { RAW_LIBRARY_ROUTES } from '../data/library/routes.ts'
import { routedLeg } from '../data/library/lookup.ts'
import { DISTANCES } from './catalog.ts'
import { haversineKm } from './geo.ts'
import { summarize } from './engine.ts'
import type { DistanceId, DurationId, Plan, PlanPoint, PlanSummary, RidePrefs } from './types.ts'

export type LibraryDifficulty = 'Easy' | 'Moderate' | 'Moderate–Advanced'
export const LIBRARY_DIFFICULTIES: LibraryDifficulty[] = ['Easy', 'Moderate', 'Moderate–Advanced']
const DIFF: Record<'E' | 'M' | 'A', LibraryDifficulty> = { E: 'Easy', M: 'Moderate', A: 'Moderate–Advanced' }

export interface LibraryLeg {
  from: string
  to: string
  km: number
  minutes: number
  roads: string[]
  via: string[]
  restricted: boolean
  straightKm: number
  /** Road goes far around a ghat, valley or reservoir (≥3.5× the straight line and ≥15 km extra) — a trek or ferry may be shorter. */
  longWayRound: boolean
}

export interface LibraryRoute {
  id: string
  city: string // start place id: pune | mumbai | nashik
  name: string
  stops: string[] // place ids in riding order, start excluded; the last one is the destination
  corridor: string
  theme: string
  difficulty: LibraryDifficulty
  season: string
  legs: LibraryLeg[]
  km: number // one-way road distance
  minutes: number // engine drive time, no traffic, no stops
  approximate: string[] // stop ids whose location is an anchor or region-level pin (distance accuracy ± a few km)
}

function build(raw: (typeof RAW_LIBRARY_ROUTES)[number]): LibraryRoute {
  const [id, city, name, stops, corridor, theme, diff, season] = raw
  const seq = [city, ...stops]
  const legs: LibraryLeg[] = seq.slice(0, -1).map((a, i) => {
    const b = seq[i + 1]
    const r = routedLeg(a, b)
    if (!r) throw new Error(`Route ${id}: no routed leg ${a} → ${b}`)
    const straightKm = haversineKm(destById(a)!, destById(b)!)
    const longWayRound = r.km >= straightKm * 3.5 && r.km - straightKm >= 15
    return { from: a, to: b, km: r.km, minutes: r.minutes, roads: r.roads, via: r.via, restricted: r.restricted, straightKm: Math.round(straightKm * 10) / 10, longWayRound }
  })
  const approximate = stops.filter((s) => ['anchor', 'region'].includes(PLACE_META[s]?.conf as PlaceConfidence))
  return {
    id, city, name, stops, corridor, theme, difficulty: DIFF[diff], season, legs,
    km: Math.round(legs.reduce((a, l) => a + l.km, 0) * 10) / 10,
    minutes: legs.reduce((a, l) => a + l.minutes, 0),
    approximate,
  }
}

let cache: LibraryRoute[] | null = null
/** All 1,000 routes (built lazily once). */
export function libraryRoutes(): LibraryRoute[] {
  if (!cache) cache = RAW_LIBRARY_ROUTES.map(build)
  return cache
}
export const libraryRouteById = (id: string) => libraryRoutes().find((r) => r.id === id)
export const destinationOf = (r: LibraryRoute) => r.stops[r.stops.length - 1]

/* ---------- route options for one destination ---------- */

export type OptionSort = 'distance' | 'time' | 'stops'

/**
 * Every library route that reaches `destId`. Routes that END there come first (they are true options for that
 * destination); routes that only pass through it follow, flagged `passThrough`.
 */
export function routeOptionsTo(destId: string, opts: { city?: string; sort?: OptionSort } = {}): { route: LibraryRoute; passThrough: boolean }[] {
  const sort = opts.sort ?? 'distance'
  const key = (r: LibraryRoute) => (sort === 'time' ? r.minutes : sort === 'stops' ? r.stops.length : r.km)
  return libraryRoutes()
    .filter((r) => (!opts.city || r.city === opts.city) && r.stops.includes(destId))
    .map((route) => ({ route, passThrough: destinationOf(route) !== destId }))
    .sort((a, b) => Number(a.passThrough) - Number(b.passThrough) || key(a.route) - key(b.route) || a.route.id.localeCompare(b.route.id))
}

/** Destinations that have at least one route ending there, with counts — for the "pick a destination" list. */
export function libraryDestinations(city?: string): { destId: string; count: number; shortestKm: number }[] {
  const m = new Map<string, { count: number; shortestKm: number }>()
  for (const r of libraryRoutes()) {
    if (city && r.city !== city) continue
    const d = destinationOf(r)
    const cur = m.get(d)
    m.set(d, { count: (cur?.count ?? 0) + 1, shortestKm: Math.min(cur?.shortestKm ?? Infinity, r.km) })
  }
  return [...m.entries()].map(([destId, v]) => ({ destId, ...v })).sort((a, b) => (destById(a.destId)?.name ?? a.destId).localeCompare(destById(b.destId)?.name ?? b.destId))
}

/* ---------- search ---------- */

export interface LibraryFilters { q: string; city: string; difficulty: string; corridor: string; dest: string; maxKm: number | null }
export const emptyLibraryFilters: LibraryFilters = { q: '', city: '', difficulty: '', corridor: '', dest: '', maxKm: null }

export function filterLibrary(f: LibraryFilters): LibraryRoute[] {
  const q = f.q.trim().toLowerCase()
  return libraryRoutes().filter((r) => {
    if (f.city && r.city !== f.city) return false
    if (f.difficulty && r.difficulty !== f.difficulty) return false
    if (f.corridor && r.corridor !== f.corridor) return false
    if (f.dest && !r.stops.includes(f.dest)) return false
    if (f.maxKm !== null && r.km > f.maxKm) return false
    if (q) {
      const hay = `${r.id} ${r.name} ${r.theme} ${r.corridor} ${r.stops.map((s) => destById(s)?.name ?? s).join(' ')}`.toLowerCase()
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false
    }
    return true
  })
}

export const corridorsOf = (city?: string) => [...new Set(libraryRoutes().filter((r) => !city || r.city === city).map((r) => r.corridor))].sort()

/* ---------- itinerary: reuse the planner engine ---------- */

const DWELL_DEST = 60
const DWELL_STOP = 30

/** Planner preferences that describe a library route (one-way, specific destination) for the given rider level. */
export function prefsForRoute(r: LibraryRoute, base: RidePrefs): RidePrefs {
  const band = DISTANCES.find((d) => d.id !== 'custom' && r.km >= d.min && r.km < d.max)
  const duration: DurationId = r.minutes > 6.5 * 60 ? 'weekend' : 'full'
  return {
    ...base,
    startText: destById(r.city)?.name ?? base.startText,
    destMode: 'specific',
    destText: destById(destinationOf(r))?.name ?? '',
    tripType: 'oneway',
    distance: (band?.id ?? 'custom') as DistanceId,
    customKm: Math.round(r.km),
    duration,
    must: [],
    breakfast: false,
  }
}

/** A planner Plan with the library route's exact stop order, so the full itinerary engine (ETAs, fuel/food, days) applies. */
export function planFromRoute(r: LibraryRoute, departure = '07:00'): Plan {
  const pid = (i: number) => `${r.id}-p${i}`
  const points: PlanPoint[] = [{ id: pid(0), destId: r.city, kind: 'start', optional: false, dwellMin: 0, why: ['Starting point'] }]
  r.stops.forEach((s, i) => {
    const last = i === r.stops.length - 1
    points.push({ id: pid(i + 1), destId: s, kind: last ? 'destination' : 'waypoint', optional: !last, dwellMin: last ? DWELL_DEST : DWELL_STOP, why: [last ? 'Route destination' : `Stop ${i + 1} on ${r.id}`] })
  })
  return { id: `lib-${r.id}`, name: `${r.id} · ${destById(r.city)?.name} → ${destById(destinationOf(r))?.name}`, style: 'scenic', points, dismissed: [], departure }
}

export function itineraryFor(r: LibraryRoute, base: RidePrefs, departure = '07:00'): { plan: Plan; prefs: RidePrefs; summary: PlanSummary } {
  const prefs = prefsForRoute(r, base)
  const plan = planFromRoute(r, departure)
  return { plan, prefs, summary: summarize(plan, prefs) }
}

export const fmtDuration = (min: number) => {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? `${h} h ${m.toString().padStart(2, '0')} min` : `${m} min`
}
