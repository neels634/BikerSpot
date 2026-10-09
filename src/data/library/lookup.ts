// Pure lookups over the generated road-distance matrix (legs.ts). No React, no stores, no destination imports,
// so data/destinations.ts and planner/geo.ts can both use it without an import cycle.
import { CHECKED_LEGS, LEG_IDS, LEG_KM10, LEG_MIN } from './legs.ts'

const N = LEG_IDS.length
const INDEX = new Map(LEG_IDS.map((id, i) => [id, i]))

export interface RoutedLeg {
  km: number // road distance, 1 decimal
  minutes: number // OSRM engine drive time: no traffic, no stops
  checked: boolean // turn-by-turn checked against roads closed to two-wheelers
  roads: string[] // main roads, longest first (checked legs only)
  via: string[] // bike-legal via points forced to avoid a restricted road (checked legs only)
  restricted: boolean // could not be routed without touching a restricted road
}

/** Routed road leg between two place ids, or null when either place is outside the routed dataset. */
export function routedLeg(a: string, b: string): RoutedLeg | null {
  const i = INDEX.get(a)
  const j = INDEX.get(b)
  if (i === undefined || j === undefined) return null
  const k10 = LEG_KM10[i * N + j]
  const min = LEG_MIN[i * N + j]
  if (k10 < 0 || min < 0) return null
  const c = CHECKED_LEGS[`${a}>${b}`] ?? CHECKED_LEGS[`${b}>${a}`]
  return { km: k10 / 10, minutes: min, checked: !!c, roads: c?.r ?? [], via: c?.v ?? [], restricted: c?.u === 1 }
}

/** Sum of routed legs along a sequence of place ids, or null if any leg is missing. */
export function routedPath(seq: string[]): { km: number; minutes: number } | null {
  let km = 0
  let minutes = 0
  for (let i = 0; i < seq.length - 1; i++) {
    const l = routedLeg(seq[i], seq[i + 1])
    if (!l) return null
    km += l.km
    minutes += l.minutes
  }
  return { km, minutes }
}

export const isRoutedPlace = (id: string) => INDEX.has(id)
