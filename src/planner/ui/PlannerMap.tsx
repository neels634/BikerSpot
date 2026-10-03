// Route map for the planner. Reuses the existing schematic Maharashtra basemap (outline + projection from components/RouteMap)
// and adds what the planner needs: arbitrary stop markers, alternative overlays, zoom/pan controls and service markers.
// Production swaps the SVG for MapLibre + licensed tiles; the props here are the only contract the rest of the planner relies on.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Crosshair, Minus, Plus } from 'lucide-react'
import { OUTLINE, curve, project } from '../../components/RouteMap.tsx'
import { destById, destinations } from '../../data/destinations.ts'
import { traitsOf } from '../catalog.ts'
import type { PlanPoint, Service } from '../types.ts'

interface Props {
  points: PlanPoint[]
  alternatives?: { id: string; label: string; destIds: string[] }[]
  services: Service[]
  activeId?: string | null
  onSelect?: (pointId: string) => void
  onAddPlace?: (destId: string) => void
  className?: string
}

const MAX_Z = 8
const MIN_Z = 0.6

export function PlannerMap({ points, alternatives = [], services, activeId, onSelect, onAddPlace, className = '' }: Props) {
  // Fit the route to the real shape of the container so short routes fill the card instead of floating in it.
  const boxRef = useRef<HTMLDivElement>(null)
  const [aspect, setAspect] = useState(1.5)
  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) setAspect(r.width / r.height) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const xy = (destId: string) => { const d = destById(destId)!; return project(d.lat, d.lon) }
  const pts = points.map((p, i) => ({ p, i, at: xy(p.destId) }))

  const fit = useMemo(() => {
    const all = [...points.map((p) => xy(p.destId)), ...alternatives.flatMap((a) => a.destIds.map(xy))]
    const xs = all.map((a) => a[0])
    const ys = all.map((a) => a[1])
    const w0 = Math.max(...xs) - Math.min(...xs)
    const h0 = Math.max(...ys) - Math.min(...ys)
    const pad = Math.max(26, Math.max(w0, h0) * 0.2)
    const w = Math.max(w0 + pad * 2, (h0 + pad * 2) * aspect, 110)
    const h = w / aspect
    return { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2, w, h }
  }, [points.map((p) => p.destId).join('>'), alternatives.map((a) => a.destIds.join('>')).join('|'), aspect])

  const [z, setZ] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  useEffect(() => { setZ(1); setPan({ x: 0, y: 0 }) }, [fit.cx, fit.cy, fit.w])

  const vbW = fit.w / z
  const vbH = fit.h / z
  const vb = `${fit.cx - vbW / 2 + pan.x} ${fit.cy - vbH / 2 + pan.y} ${vbW} ${vbH}`
  const u = vbW / 700 // one "screen-ish" unit: keeps markers a constant visual size at every zoom level

  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('[data-marker]')) return
    drag.current = { x: e.clientX, y: e.clientY, moved: false }
    svgRef.current?.setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !svgRef.current) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    d.moved = true
    const upp = vbW / svgRef.current.getBoundingClientRect().width
    setPan((p) => ({ x: p.x - dx * upp, y: p.y - dy * upp }))
    d.x = e.clientX
    d.y = e.clientY
  }
  const onUp = () => { suppressClick.current = !!drag.current?.moved; drag.current = null; setTimeout(() => { suppressClick.current = false }, 0) }

  const outline = OUTLINE.map(([lon, lat]) => project(lat, lon).join(',')).join(' ')
  const onRoute = new Set(points.map((p) => p.destId))
  const seen = new Set<string>()
  const legs = pts.slice(0, -1).map((a, i) => {
    const b = pts[i + 1]
    const key = `${a.p.destId}>${b.p.destId}`
    const rev = `${b.p.destId}>${a.p.destId}`
    const isReturn = seen.has(rev)
    seen.add(key)
    return { a: a.at, b: b.at, isReturn, i }
  })
  const svcBy = new Map<string, Service[]>()
  for (const s of services) svcBy.set(s.pointId, [...(svcBy.get(s.pointId) ?? []), s])
  const firstOf = new Map<string, number>()
  pts.forEach((x) => { if (!firstOf.has(x.p.destId)) firstOf.set(x.p.destId, x.i) })

  const zoomBtn = 'grid h-9 w-9 place-items-center border-line text-ink hover:bg-surface-2 disabled:opacity-40'
  return (
    <div ref={boxRef} className={`relative h-full w-full select-none ${className}`}>
      <svg
        ref={svgRef}
        viewBox={vb}
        role="img"
        aria-label={`Schematic route map: ${points.map((p) => destById(p.destId)?.name).join(', then ')}`}
        className="h-full w-full touch-none cursor-grab active:cursor-grabbing"
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <defs>
          <pattern id="pm-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#7a6a50" strokeOpacity=".08" /></pattern>
          <linearGradient id="pm-sea" x1="0" x2="1"><stop offset="0" stopColor="#cfe0e8" /><stop offset="1" stopColor="#e9eff1" /></linearGradient>
        </defs>
        <rect x="-3000" y="-3000" width="7000" height="7000" fill="#e9eff1" />
        <rect x="-3000" y="-3000" width="3200" height="7000" fill="url(#pm-sea)" />
        <rect x="-3000" y="-3000" width="7000" height="7000" fill="url(#pm-grid)" />
        <polygon points={outline} fill="#f6f1e6" stroke="#cbbd9f" strokeWidth={2 * u} strokeLinejoin="round" />
        <path d={`M${project(20.2, 73.5).join(',')} C ${project(19, 73.4).join(' ')}, ${project(17.5, 73.6).join(' ')}, ${project(15.9, 74.0).join(' ')}`} stroke="#8a7a5c" strokeOpacity=".14" strokeWidth={16 * u} fill="none" strokeLinecap="round" />
        <text x={project(17.8, 72.55)[0]} y={project(17.8, 72.55)[1]} fill="#5b8fa8" fillOpacity=".8" fontSize={14 * u} letterSpacing="3" transform={`rotate(-90 ${project(17.8, 72.55)[0]} ${project(17.8, 72.55)[1]})`}>ARABIAN SEA</text>

        {/* other known places: context, and tap-to-add */}
        {destinations.filter((d) => !onRoute.has(d.id)).map((d) => {
          const [x, y] = project(d.lat, d.lon)
          return (
            <g key={d.id} data-marker onClick={() => { if (!suppressClick.current) onAddPlace?.(d.id) }} style={{ cursor: onAddPlace ? 'pointer' : undefined }}>
              <circle cx={x} cy={y} r={9 * u} fill="transparent" />
              <circle cx={x} cy={y} r={3.4 * u} fill="#a39d94" stroke="#fff" strokeWidth={1.5 * u} />
              {z >= 1.8 && <text x={x + 7 * u} y={y + 3.5 * u} fontSize={10.5 * u} fill="#6f6a62" stroke="#fff" strokeWidth={3 * u} paintOrder="stroke">{d.name}</text>}
              {onAddPlace && <title>{`Add ${d.name} as a stop`}</title>}
            </g>
          )
        })}

        {/* alternatives, faint */}
        {alternatives.map((alt) => {
          const q = alt.destIds.map(xy)
          return <path key={alt.id} d={q.slice(0, -1).map((a, i) => curve(a, q[i + 1], 0.14)).join(' ')} fill="none" stroke="#8a8479" strokeOpacity=".5" strokeWidth={2.2 * u} strokeDasharray={`${7 * u} ${6 * u}`} strokeLinecap="round"><title>{alt.label}</title></path>
        })}

        {/* selected route */}
        {legs.map((l) => (
          <g key={l.i}>
            <path d={curve(l.a, l.b, l.isReturn ? -0.2 : 0.14)} fill="none" stroke="#fff" strokeWidth={7 * u} strokeLinecap="round" strokeOpacity=".9" />
            <path d={curve(l.a, l.b, l.isReturn ? -0.2 : 0.14)} fill="none" stroke="#a56a2f" strokeWidth={4 * u} strokeLinecap="round" strokeDasharray={l.isReturn ? `${9 * u} ${6 * u}` : undefined} />
          </g>
        ))}

        {/* markers: one per place; a returning route doesn't draw the start twice */}
        {pts.filter((x) => firstOf.get(x.p.destId) === x.i).map(({ p, i, at }) => {
          const [x, y] = at
          const d = destById(p.destId)!
          const isStart = p.kind === 'start'
          const isDest = p.kind === 'destination'
          const scenic = traitsOf(p.destId).some((t) => t === 'scenic' || t === 'photo')
          const active = activeId === p.id || (isStart && points[points.length - 1]?.id === activeId)
          const r = (isDest ? 12 : isStart ? 11 : 10) * u
          const fill = isStart ? '#2f9e6b' : isDest ? '#1d1b19' : '#a56a2f'
          const num = pts.slice(0, i).filter((q) => q.p.kind === 'waypoint').length + 1
          const label = isStart ? 'S' : isDest ? '★' : String(num)
          const above = i % 2 === 1
          const sv = svcBy.get(p.id) ?? []
          return (
            <g
              key={p.id}
              data-marker
              role="button"
              tabIndex={0}
              aria-label={`${d.name}, ${isStart ? 'start' : isDest ? 'destination' : `stop ${num}`}`}
              style={{ cursor: onSelect ? 'pointer' : undefined, outline: 'none' }}
              onClick={() => { if (!suppressClick.current) onSelect?.(p.id) }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(p.id) } }}
            >
              {active && <circle cx={x} cy={y} r={r + 7 * u} fill="none" stroke="#a56a2f" strokeWidth={2.5 * u} strokeOpacity=".55" />}
              {scenic && !isStart && <circle cx={x} cy={y} r={r + 3.2 * u} fill="none" stroke="#d9a566" strokeWidth={2 * u} strokeDasharray={`${2.5 * u} ${2.5 * u}`} />}
              <circle cx={x} cy={y} r={r} fill={fill} stroke="#fff" strokeWidth={2.4 * u} />
              <text x={x} y={y + 4.2 * u} textAnchor="middle" fontSize={12 * u} fontWeight={800} fill="#fff">{label}</text>
              <text x={x + (r + 5 * u)} y={y + (above ? -r * 0.7 : r * 0.9)} fontSize={13 * u} fontWeight={700} fill="#1d1b19" stroke="#fff" strokeWidth={3.6 * u} paintOrder="stroke">{d.name}</text>
              {sv.map((s, k) => (
                <g key={s.key} transform={`translate(${x - r - 5 * u - (k + 1) * 15 * u} ${y - 22 * u})`}>
                  <rect width={13 * u} height={13 * u} rx={3 * u} fill={s.kind === 'fuel' ? '#2f6fb2' : '#c9751b'} stroke="#fff" strokeWidth={1.5 * u} />
                  <text x={6.5 * u} y={10 * u} textAnchor="middle" fontSize={9 * u} fontWeight={800} fill="#fff">{s.kind === 'fuel' ? 'F' : 'C'}</text>
                  <title>{s.kind === 'fuel' ? 'Fuel stop (town-level, unverified)' : 'Food stop (venue not specified)'}</title>
                </g>
              ))}
            </g>
          )
        })}
      </svg>

      <div className="absolute right-2.5 top-2.5 flex flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-md" role="group" aria-label="Map zoom">
        <button type="button" className={`${zoomBtn} border-b`} aria-label="Zoom in" disabled={z >= MAX_Z} onClick={() => setZ((v) => Math.min(MAX_Z, v * 1.5))}><Plus size={16} /></button>
        <button type="button" className={`${zoomBtn} border-b`} aria-label="Zoom out" disabled={z <= MIN_Z} onClick={() => setZ((v) => Math.max(MIN_Z, v / 1.5))}><Minus size={16} /></button>
        <button type="button" className={zoomBtn} aria-label="Fit route to view" onClick={() => { setZ(1); setPan({ x: 0, y: 0 }) }}><Crosshair size={15} /></button>
      </div>

      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-14 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/90 px-2.5 py-1.5 text-[10px] font-medium text-ink/80 shadow">
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-good" /> Start</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-accent" /> Stop</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-ink" /> Destination</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full border border-dashed border-accent-2" /> Scenic</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#2f6fb2]" /> Fuel</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#c9751b]" /> Food</span>
      </div>
    </div>
  )
}
