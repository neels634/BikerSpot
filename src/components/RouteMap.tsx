// Schematic map basics shared by the SVG fallback maps (planner/ui/Basemap, PlannerMap, MeetupMap): the outline of
// Maharashtra (not survey-accurate), the projection and the curved leg path. The real road map is planner/ui/RoadMap.
export const OUTLINE: [number, number][] = [
  [72.75, 20.2], [73.1, 18.5], [73.45, 15.85], [74.25, 15.7], [74.6, 16.6], [75.4, 17.0], [76.0, 17.2], [77.2, 17.9], [77.6, 19.0], [78.3, 19.4],
  [79.0, 19.3], [80.1, 19.6], [80.5, 20.3], [80.1, 21.2], [79.3, 21.9], [78.2, 21.7], [77.0, 21.6], [76.0, 21.4], [75.3, 21.2], [74.4, 21.6],
  [73.9, 21.4], [73.5, 20.9], [72.9, 20.7],
]
const BOUNDS = { lonMin: 72.2, lonMax: 81.0, latMin: 15.3, latMax: 22.2 }
const W = 880
const H = 740

export const project = (lat: number, lon: number, box = BOUNDS, w = W, h = H): [number, number] => [
  ((lon - box.lonMin) / (box.lonMax - box.lonMin)) * w,
  ((box.latMax - lat) / (box.latMax - box.latMin)) * h,
]

export function curve(a: [number, number], b: [number, number], bow = 0.18) {
  const mx = (a[0] + b[0]) / 2
  const my = (a[1] + b[1]) / 2
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const cx = mx - dy * bow
  const cy = my + dx * bow
  return `M${a[0]},${a[1]} Q${cx},${cy} ${b[0]},${b[1]}`
}
