import { destById, destinations, routes as allRoutes } from '../data/destinations'
import type { Route } from '../data/types'

// Schematic map of Maharashtra (not survey-accurate). Production uses MapLibre + a licensed tile/route provider.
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

interface Props {
  routes?: Route[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  focus?: Route // fit view to this route
  showDestinations?: boolean
  className?: string
}

export function RouteMap({ routes = allRoutes, selectedId, onSelect, focus, showDestinations = true, className = '' }: Props) {
  let vb = `0 0 ${W} ${H}`
  let zoom = 1
  if (focus) {
    const pts = [focus.from, ...focus.via, focus.to].map((id) => destById(id)!).map((d) => project(d.lat, d.lon))
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    const pad = 70
    const x0 = Math.min(...xs) - pad
    const y0 = Math.min(...ys) - pad
    const w = Math.max(Math.max(...xs) - Math.min(...xs) + pad * 2, 260)
    const h = Math.max(Math.max(...ys) - Math.min(...ys) + pad * 2, 140)
    const ratio = 2.2
    const nw = Math.max(w, h * ratio)
    const nh = nw / ratio
    vb = `${x0 - (nw - w) / 2} ${y0 - (nh - h) / 2} ${nw} ${nh}`
    zoom = (nw / W) * 1.5
  }
  const outline = OUTLINE.map(([lon, lat]) => project(lat, lon).join(',')).join(' ')
  const drawn = focus ? [focus] : routes
  const shownDest = new Set<string>()
  drawn.forEach((r) => [r.from, ...r.via, r.to].forEach((d) => shownDest.add(d)))
  const dests = focus ? destinations.filter((d) => shownDest.has(d.id)) : showDestinations ? destinations : []

  return (
    <svg viewBox={vb} className={`h-full w-full ${className}`} role="img" aria-label="Schematic map of routes in Maharashtra" preserveAspectRatio="xMidYMid meet">
      <defs>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="#7a6a50" strokeOpacity=".08" />
        </pattern>
        <linearGradient id="sea" x1="0" x2="1">
          <stop offset="0" stopColor="#cfe0e8" />
          <stop offset="1" stopColor="#e9eff1" />
        </linearGradient>
      </defs>
      <rect x="-2000" y="-2000" width="5000" height="5000" fill="#e9eff1" />
      <rect x="-2000" y="-2000" width="2200" height="5000" fill="url(#sea)" />
      <rect x="-2000" y="-2000" width="5000" height="5000" fill="url(#grid)" />
      <polygon points={outline} fill="#f6f1e6" stroke="#cbbd9f" strokeWidth={2 * zoom} strokeLinejoin="round" />
      {/* Sahyadri ridge hint */}
      <path d={`M${project(20.2, 73.5).join(',')} C ${project(19, 73.4).join(' ')}, ${project(17.5, 73.6).join(' ')}, ${project(15.9, 74.0).join(' ')}`} stroke="#8a7a5c" strokeOpacity=".14" strokeWidth={16 * zoom} fill="none" strokeLinecap="round" />
      <text x={project(17.8, 72.55)[0]} y={project(17.8, 72.55)[1]} fill="#5b8fa8" fillOpacity=".8" fontSize={15 * zoom} letterSpacing="3" transform={`rotate(-90 ${project(17.8, 72.55)[0]} ${project(17.8, 72.55)[1]})`}>
        ARABIAN SEA
      </text>

      {drawn.map((r) => {
        const pts = [r.from, ...r.via, r.to].map((id) => destById(id)!).map((d) => project(d.lat, d.lon))
        const sel = selectedId === r.id || !!focus
        const d = pts
          .slice(0, -1)
          .map((p, i) => curve(p, pts[i + 1], 0.14))
          .join(' ')
        return (
          <g key={r.id}>
            <path d={d} stroke="#a56a2f" strokeOpacity={sel ? 1 : 0.35} strokeWidth={(sel ? 4 : 2) * zoom} fill="none" strokeLinecap="round" strokeDasharray={sel ? undefined : `${6 * zoom} ${5 * zoom}`} />
            {onSelect && <path d={d} stroke="transparent" strokeWidth={16} fill="none" style={{ cursor: 'pointer' }} onClick={() => onSelect(r.id)}><title>{r.name}</title></path>}
          </g>
        )
      })}

      {dests.map((d) => {
        const [x, y] = project(d.lat, d.lon)
        const stopIdx = focus ? [focus.from, ...focus.via, focus.to].indexOf(d.id) : 0
        const dy = focus ? (stopIdx % 2 ? 26 : -14) * zoom : 4 * zoom
        const active = drawn.some((r) => (selectedId === r.id || focus) && [r.from, ...r.via, r.to].includes(d.id))
        const major = d.id === 'pune' || d.id === 'mumbai' || d.id === 'nashik'
        return (
          <g key={d.id}>
            <circle cx={x} cy={y} r={(active ? 8 : major ? 6 : 4) * zoom} fill={active ? '#a56a2f' : major ? '#1d1b19' : '#8a8479'} stroke="#ffffff" strokeWidth={2 * zoom} />
            {(active || major || focus) && (
              <text x={x + 11 * zoom} y={y + dy} fontSize={(active ? 15 : 12) * zoom} fill={active ? '#1d1b19' : '#4a463f'} fontWeight={active ? 700 : 500} stroke="#ffffff" strokeWidth={3 * zoom} paintOrder="stroke">
                {d.name}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
