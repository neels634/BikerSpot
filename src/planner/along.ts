// "Spots along the way": places near the line of a planned route, filtered by kind and by how far off the route the
// rider is willing to go. Pure (no React, no network), so it is unit-tested (along.test.ts).
// Distances off the route are straight-line estimates and are labelled as such in the UI; positions along the route
// are measured on the drawn route line (the checked road shape where there is one, else a straight leg).
import { destinations } from '../data/destinations.ts'
import type { DestCategory, Destination } from '../data/types.ts'
import { PLACE_META } from '../data/library/places.ts'
import { PLANNER_EXCLUDED } from './catalog.ts'
import type { DetourId, SpotType } from './types.ts'

export type LngLat = [number, number]

export const DETOURS: { id: DetourId; label: string; hint: string; km: number }[] = [
  { id: 'road', label: 'Right on the road', hint: 'up to 2 km', km: 2 },
  { id: 'short', label: 'Short detour', hint: 'up to 5 km', km: 5 },
  { id: 'worth', label: 'Worth a detour', hint: 'up to 12 km', km: 12 },
  { id: 'far', label: 'Bigger detours', hint: 'up to 25 km', km: 25 },
]
export const DEFAULT_DETOUR: DetourId = 'short'
export const detourKm = (id: DetourId) => DETOURS.find((d) => d.id === id)?.km ?? 5

export const SPOT_TYPES: { id: SpotType; label: string; categories: DestCategory[] }[] = [
  { id: 'viewpoint', label: 'Viewpoints & ghats', categories: ['Viewpoint', 'Mountain pass'] },
  { id: 'water', label: 'Lakes, dams & beaches', categories: ['Lake', 'Beach'] },
  { id: 'fort', label: 'Forts', categories: ['Fort'] },
  { id: 'hill', label: 'Hill stations', categories: ['Hill station'] },
  { id: 'nature', label: 'Forests & countryside', categories: ['Forest', 'Countryside'] },
  { id: 'town', label: 'Towns (food & fuel)', categories: ['Town'] },
  { id: 'heritage', label: 'Heritage & temples', categories: ['Heritage'] },
]
export const DEFAULT_SPOT_TYPES: SpotType[] = ['viewpoint', 'water', 'fort', 'hill', 'nature', 'town']
export const spotTypeOf = (c: DestCategory): SpotType | undefined => SPOT_TYPES.find((t) => t.categories.includes(c))?.id

export interface Spot {
  destId: string
  name: string
  category: DestCategory
  type: SpotType
  /** Straight-line distance from the place to the nearest point of the route line, km (an estimate). */
  offKm: number
  /** How far along the route line that nearest point is, km from the start. */
  atKm: number
  /** Place pinned to an anchor or a region, not the exact spot (shown with ≈). */
  approx: boolean
}

const R = 6371
const rad = (d: number) => (d * Math.PI) / 180

/** Local flat projection in km around a reference latitude (accurate enough at a few hundred km). */
const project = (lat0: number) => ([lon, lat]: LngLat): [number, number] => [R * rad(lon) * Math.cos(rad(lat0)), R * rad(lat)]

/**
 * Places within `maxOffKm` of the route line, of the chosen kinds, nearest to the start first. Places already on the
 * route (`exclude`) and places the planner never suggests (ferry points, region-level pins) are left out.
 */
export function spotsAlong(line: LngLat[], opts: { maxOffKm: number; types: SpotType[]; exclude?: Iterable<string>; places?: Destination[] }): Spot[] {
  if (line.length < 2 || !opts.types.length) return []
  const skip = new Set(opts.exclude ?? [])
  const lat0 = line.reduce((a, p) => a + p[1], 0) / line.length
  const P = project(lat0)
  const pts = line.map(P)
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const out: Spot[] = []
  for (const d of opts.places ?? destinations) {
    if (skip.has(d.id) || PLANNER_EXCLUDED.has(d.id)) continue
    const type = spotTypeOf(d.category)
    if (!type || !opts.types.includes(type)) continue
    const [x, y] = P([d.lon, d.lat])
    let best = Infinity, at = 0
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i]
      const dx = bx - ax, dy = by - ay
      const len2 = dx * dx + dy * dy
      const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0
      const dist = Math.hypot(x - (ax + t * dx), y - (ay + t * dy))
      if (dist < best) { best = dist; at = cum[i - 1] + t * Math.sqrt(len2) }
    }
    if (best <= opts.maxOffKm) {
      out.push({ destId: d.id, name: d.name, category: d.category, type, offKm: Math.round(best * 10) / 10, atKm: Math.round(at), approx: ['anchor', 'region'].includes(PLACE_META[d.id]?.conf ?? '') })
    }
  }
  return out.sort((a, b) => a.atKm - b.atKm || a.offKm - b.offKm)
}

/** "on the road" for spots within half a kilometre of the line, else "≈ 2.9 km off the road". */
export const offLabel = (offKm: number) => (offKm <= 0.5 ? 'on the road' : `≈ ${offKm} km off the road`)
