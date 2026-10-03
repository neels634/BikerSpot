// Text used when sharing a ride summary. Always carries the prototype disclaimer so estimates are not mistaken for live data.
import { destById } from '../data/destinations.ts'
import { hoursLabel as fmtHours } from './format.ts'
import { curatedRouteBetween } from './geo.ts'
import type { Plan, PlanSummary } from './types.ts'

export function shareText(name: string, plan: Plan, s: PlanSummary): string {
  const names = plan.points.map((x) => destById(x.destId)?.name ?? x.destId)
  const stops = plan.points.filter((x) => x.kind === 'waypoint').map((x) => destById(x.destId)?.name)
  return [
    `🏍️ ${name}`,
    `${names[0]} → ${names.slice(1).join(' → ')}`,
    `~${s.km} km · ~${fmtHours(s.totalHours)} incl. stops · ${s.difficulty} · ${s.days.length} day${s.days.length === 1 ? '' : 's'}`,
    stops.length ? `Stops: ${stops.join(', ')}` : '',
    'Planned with the BikerSpot AI Ride Planner (prototype estimate — check roads, weather and fuel before you ride).',
  ].filter(Boolean).join('\n')
}

/** If the plan is just a curated library route (there and optionally back), the community post can link to it. */
export function curatedRouteIdFor(plan: Plan): string | undefined {
  const pts = plan.points
  const real = pts.filter((x) => x.kind !== 'end')
  if (real.length !== 2) return undefined
  return curatedRouteBetween(real[0].destId, real[1].destId)?.id
}
