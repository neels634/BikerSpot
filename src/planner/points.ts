// Map points for a plain list of stops (a curated route, a booked ride): first is the start, last the destination,
// the rest stops in order. Pure, so it is unit-tested (points.test.ts); used to draw those routes on the road map.
import type { PlanPoint } from './types.ts'

export function pointsFor(destIds: string[], prefix = 'r'): PlanPoint[] {
  const last = destIds.length - 1
  return destIds.map((destId, i) => ({
    id: `${prefix}-${i}`,
    destId,
    kind: i === 0 ? 'start' : i === last ? 'destination' : 'waypoint',
    optional: false,
    dwellMin: 0,
    why: [],
  }))
}
