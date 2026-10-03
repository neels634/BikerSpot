// Plain-language comparisons between route alternatives. Derived only from computed numbers, never from superlatives:
// the planner does not claim any option is the best or safest.
import { destById } from '../data/destinations.ts'
import { hoursLabel as fmtHours } from './format.ts'
import { summarize } from './engine.ts'
import type { Plan, PlanSummary, RidePrefs, RideStyle } from './types.ts'

export const STYLE_LABEL: Record<RideStyle, string> = { scenic: 'Scenic', balanced: 'Balanced', fastest: 'Fastest' }
export const STYLE_BLURB: Record<RideStyle, string> = {
  scenic: 'Prioritises places that match your interests',
  balanced: 'Weighs scenery against distance and time',
  fastest: 'Prioritises the shortest estimated riding time',
}

export const stopCount = (p: Plan) => p.points.filter((x) => x.kind === 'waypoint').length

export function differences(plans: Plan[], prefs: RidePrefs): Record<string, string[]> {
  const sums = new Map<string, PlanSummary>(plans.map((p) => [p.id, summarize(p, prefs)]))
  const out: Record<string, string[]> = {}
  for (const p of plans) {
    const s = sums.get(p.id)!
    const lines: string[] = []
    for (const o of plans) {
      if (o.id === p.id) continue
      const t = sums.get(o.id)!
      const dKm = s.km - t.km
      const dH = s.rideHours - t.rideHours
      const dStops = stopCount(p) - stopCount(o)
      const parts: string[] = []
      if (Math.abs(dKm) >= 5) parts.push(`${Math.abs(dKm)} km ${dKm > 0 ? 'longer' : 'shorter'}`)
      if (Math.abs(dH) >= 0.25) parts.push(`${fmtHours(Math.abs(dH))} ${dH > 0 ? 'more' : 'less'} riding`)
      if (dStops !== 0) parts.push(`${Math.abs(dStops)} ${dStops > 0 ? 'more' : 'fewer'} stop${Math.abs(dStops) === 1 ? '' : 's'}`)
      if (s.difficulty !== t.difficulty) parts.push(`rated ${s.difficulty}, not ${t.difficulty}`)
      lines.push(parts.length ? `vs ${STYLE_LABEL[o.style]}: ${parts.join(', ')}` : `vs ${STYLE_LABEL[o.style]}: very similar on distance and time`)
    }
    out[p.id] = lines
  }
  return out
}

/** The 2–3 most notable places on a plan, for compact cards. */
export const keyPlaces = (p: Plan, n = 3) =>
  p.points.filter((x) => x.kind === 'waypoint' || x.kind === 'destination').slice(0, n).map((x) => destById(x.destId)?.name ?? x.destId)
