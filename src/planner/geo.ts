// Geospatial helpers for the planner. Leg distances and times come from the route-library road matrix (OpenStreetMap
// routing via OSRM, roads closed to two-wheelers avoided on checked legs) whenever both places are in it; otherwise the
// curated sample route; otherwise a clearly-labelled straight-line estimate. A live routing provider would replace `leg()`.
import { destById, destinations, routes } from '../data/destinations.ts'
import { routedLeg } from '../data/library/lookup.ts'
import type { Destination } from '../data/types.ts'
import type { Leg, RoadClass } from './types.ts'

const R = 6371
const rad = (d: number) => (d * Math.PI) / 180

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Compass bearing a→b in degrees, used to spot zig-zag waypoint orders. */
export function bearing(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat))
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon))
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

export const ROAD_FACTOR = 1.35
export const SPEED_KMH: Record<RoadClass, number> = { Highway: 62, 'State road': 46, 'Ghat road': 34, 'Coastal road': 44 }

const AREAS: { match: RegExp; label: string; ids: string[] }[] = [
  { match: /\bkonkan\b|\bcoast(al)?\b/, label: 'Konkan coast', ids: ['alibag', 'harihareshwar', 'ganpatipule', 'tarkarli'] },
  { match: /\bwestern ghats?\b|\bsahyadri\b|\bghats?\b/, label: 'Western Ghats', ids: ['lonavala', 'tamhini', 'malshej', 'mahabaleshwar', 'amboli', 'igatpuri', 'bhimashankar'] },
]

export type Resolved = { kind: 'place'; dest: Destination } | { kind: 'area'; label: string; candidates: string[] } | null

/** Match free text against the dataset ("Pune, Maharashtra" → Pune). Unknown places return null; nothing is invented. */
export function resolvePlace(text: string): Resolved {
  const t = text.trim().toLowerCase()
  if (t.length < 2) return null
  const head = t.split(',')[0].trim()
  const exact = destinations.find((d) => d.name.toLowerCase() === head || d.id === head)
  if (exact) return { kind: 'place', dest: exact }
  const starts = destinations.find((d) => d.name.toLowerCase().startsWith(head) || head.startsWith(d.name.toLowerCase().split(' ')[0]))
  if (starts && head.length >= 3) return { kind: 'place', dest: starts }
  const area = AREAS.find((a) => a.match.test(t))
  if (area) return { kind: 'area', label: area.label, candidates: area.ids }
  return null
}

export function nearestDest(lat: number, lon: number): { dest: Destination; km: number } {
  let best = destinations[0]
  let bestKm = Infinity
  for (const d of destinations) {
    const km = haversineKm({ lat, lon }, d)
    if (km < bestKm) { best = d; bestKm = km }
  }
  return { dest: best, km: Math.round(bestKm) }
}

function guessRoad(a: Destination, b: Destination, km: number): RoadClass {
  const coastal = (d: Destination) => d.category === 'Beach'
  if (coastal(a) && coastal(b)) return 'Coastal road'
  const hilly = (d: Destination) => ['Mountain pass', 'Hill station', 'Forest', 'Fort', 'Viewpoint'].includes(d.category)
  if (hilly(a) || hilly(b)) return 'Ghat road'
  if (coastal(a) || coastal(b)) return km > 150 ? 'Highway' : 'Coastal road'
  return km > 140 ? 'Highway' : 'State road'
}

const cache = new Map<string, Leg>()
const curatedBetween = (a: string, b: string) =>
  routes.filter((r) => (r.from === a && r.to === b) || (r.from === b && r.to === a)).sort((x, y) => x.km - y.km)[0]

export function leg(a: string, b: string): Leg {
  const key = `${a}>${b}`
  const hit = cache.get(key)
  if (hit) return hit
  const A = destById(a)
  const B = destById(b)
  if (!A || !B) throw new Error(`Unknown place: ${!A ? a : b}`)
  const cur = curatedBetween(a, b)
  const routed = routedLeg(a, b)
  let out: Leg
  if (routed) {
    // Road class is still a heuristic (curated route's class when there is one); distance and time are routed.
    const road = cur?.road ?? guessRoad(A, B, routed.km)
    out = { from: a, to: b, km: Math.round(routed.km), hours: Math.max(5, routed.minutes) / 60, road, basis: 'routed', roads: routed.roads, checked: routed.checked, restricted: routed.restricted }
  } else if (cur) {
    out = { from: a, to: b, km: cur.km, hours: Math.round(cur.hours * 4) / 4 || 0.25, road: cur.road, basis: 'curated' }
  } else {
    const straight = haversineKm(A, B) * ROAD_FACTOR
    const km = Math.max(5, Math.round(straight / 5) * 5)
    const road = guessRoad(A, B, km)
    out = { from: a, to: b, km, hours: Math.max(0.25, Math.round((km / SPEED_KMH[road]) * 4) / 4), road, basis: 'estimate' }
  }
  cache.set(key, out)
  return out
}

export const curatedRouteBetween = (a: string, b: string) => curatedBetween(a, b)
