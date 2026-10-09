// Converging-routes map for Meet-in-the-Middle: one coloured line per rider from their start to the shared spot.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Crosshair, Minus, Plus } from 'lucide-react'
import { curve, project } from '../../components/RouteMap.tsx'
import { destById } from '../../data/destinations.ts'
import { fmtClock } from '../engine.ts'
import { spotName, type SpotOption } from '../meetup.ts'
import { Basemap } from './Basemap.tsx'

export const RIDER_COLORS = ['#a56a2f', '#2f6fb2', '#2f9e6b', '#8a4fb0', '#c9541f']

export function MeetupMap({ option, ghost, className = '' }: { option: SpotOption; ghost?: SpotOption | null; className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [aspect, setAspect] = useState(1.5)
  const [z, setZ] = useState(1)
  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) setAspect(r.width / r.height) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const xy = (id: string) => { const d = destById(id)!; return project(d.lat, d.lon) }
  const ids = [...option.legs.map((l) => l.startId), option.destId, ...(ghost ? [ghost.destId] : [])]
  const fit = useMemo(() => {
    const p = ids.map(xy)
    const xs = p.map((a) => a[0])
    const ys = p.map((a) => a[1])
    const w0 = Math.max(...xs) - Math.min(...xs)
    const h0 = Math.max(...ys) - Math.min(...ys)
    const pad = Math.max(30, Math.max(w0, h0) * 0.2)
    const w = Math.max(w0 + pad * 2, (h0 + pad * 2) * aspect, 120)
    return { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2, w, h: w / aspect }
  }, [ids.join('>'), aspect])
  useEffect(() => setZ(1), [fit.cx, fit.cy, fit.w])
  const vbW = fit.w / z
  const vbH = fit.h / z
  const u = vbW / 700
  const spot = xy(option.destId)
  const btn = 'grid h-9 w-9 place-items-center border-line text-ink hover:bg-surface-2 disabled:opacity-40'

  return (
    <div ref={boxRef} className={`relative h-full w-full select-none ${className}`}>
      <svg viewBox={`${fit.cx - vbW / 2} ${fit.cy - vbH / 2} ${vbW} ${vbH}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet" role="img"
        aria-label={`Map: ${option.legs.map((l) => `${l.rider.name} from ${destById(l.startId)?.name}`).join(', ')} meeting at ${spotName(option.destId)}`}>
        <Basemap u={u} />
        {ghost && ghost.legs.map((l) => (
          <path key={'g' + l.rider.id} d={curve(xy(l.startId), xy(ghost.destId), 0.14)} fill="none" stroke="#8a8479" strokeOpacity=".55" strokeWidth={2.4 * u} strokeDasharray={`${7 * u} ${6 * u}`} strokeLinecap="round" />
        ))}
        {ghost && ghost.destId !== option.destId && (
          <g>
            <circle cx={xy(ghost.destId)[0]} cy={xy(ghost.destId)[1]} r={9 * u} fill="#fff" stroke="#8a8479" strokeWidth={2 * u} strokeDasharray={`${3 * u} ${3 * u}`} />
            <text x={xy(ghost.destId)[0] + 13 * u} y={xy(ghost.destId)[1] + 4 * u} fontSize={11.5 * u} fill="#6f6a62" stroke="#fff" strokeWidth={3 * u} paintOrder="stroke">{spotName(ghost.destId)} (before)</text>
          </g>
        )}
        {option.legs.map((l, i) => {
          const c = RIDER_COLORS[i % RIDER_COLORS.length]
          const d = curve(xy(l.startId), spot, 0.14 + (i % 2 ? 0.04 : -0.04))
          return (
            <g key={l.rider.id}>
              <path d={d} fill="none" stroke="#fff" strokeWidth={7.5 * u} strokeLinecap="round" strokeOpacity=".9" />
              <path d={d} fill="none" stroke={c} strokeWidth={4.2 * u} strokeLinecap="round" />
            </g>
          )
        })}
        {option.legs.map((l, i) => {
          const [x, y] = xy(l.startId)
          const c = RIDER_COLORS[i % RIDER_COLORS.length]
          return (
            <g key={'s' + l.rider.id}>
              <circle cx={x} cy={y} r={11 * u} fill={c} stroke="#fff" strokeWidth={2.4 * u} />
              <text x={x} y={y + 4.4 * u} textAnchor="middle" fontSize={12.5 * u} fontWeight={800} fill="#fff">{l.rider.name.trim().charAt(0).toUpperCase() || '?'}</text>
              <text x={x + 16 * u} y={y + 4 * u} fontSize={12 * u} fontWeight={700} fill="#1d1b19" stroke="#fff" strokeWidth={3.4 * u} paintOrder="stroke">{destById(l.startId)?.name} · {fmtClock(l.depart)}</text>
            </g>
          )
        })}
        <g>
          <circle cx={spot[0]} cy={spot[1]} r={19 * u} fill="none" stroke="#a56a2f" strokeOpacity=".4" strokeWidth={2.5 * u}><animate attributeName="r" values={`${14 * u};${24 * u};${14 * u}`} dur="2.6s" repeatCount="indefinite" /><animate attributeName="stroke-opacity" values=".6;0;.6" dur="2.6s" repeatCount="indefinite" /></circle>
          <circle cx={spot[0]} cy={spot[1]} r={14 * u} fill="#1d1b19" stroke="#fff" strokeWidth={2.8 * u} />
          <text x={spot[0]} y={spot[1] + 5 * u} textAnchor="middle" fontSize={15 * u} fontWeight={800} fill="#fff">★</text>
          <text x={spot[0] + 20 * u} y={spot[1] - 6 * u} fontSize={14.5 * u} fontWeight={800} fill="#1d1b19" stroke="#fff" strokeWidth={4 * u} paintOrder="stroke">{spotName(option.destId)}</text>
          <text x={spot[0] + 20 * u} y={spot[1] + 10 * u} fontSize={11.5 * u} fontWeight={600} fill="#6f4a1f" stroke="#fff" strokeWidth={3.4 * u} paintOrder="stroke">Meet {fmtClock(option.meet)}</text>
        </g>
      </svg>
      <div className="absolute right-2.5 top-2.5 flex flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-md" role="group" aria-label="Map zoom">
        <button type="button" className={`${btn} border-b`} aria-label="Zoom in" disabled={z >= 6} onClick={() => setZ((v) => Math.min(6, v * 1.5))}><Plus size={16} /></button>
        <button type="button" className={`${btn} border-b`} aria-label="Zoom out" disabled={z <= 0.6} onClick={() => setZ((v) => Math.max(0.6, v / 1.5))}><Minus size={16} /></button>
        <button type="button" className={btn} aria-label="Fit all riders to view" onClick={() => setZ(1)}><Crosshair size={15} /></button>
      </div>
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-14 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-surface/90 px-2.5 py-1.5 text-[10px] font-medium text-ink/80 shadow">
        {option.legs.map((l, i) => <span key={l.rider.id} className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full" style={{ background: RIDER_COLORS[i % RIDER_COLORS.length] }} /> {l.rider.name}</span>)}
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-ink" /> Meetup spot</span>
        {ghost && <span className="flex items-center gap-1"><i className="h-0 w-3 border-t-2 border-dashed border-mute" /> Previous plan</span>}
      </div>
    </div>
  )
}
