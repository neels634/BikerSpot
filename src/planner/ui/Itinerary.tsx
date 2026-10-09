import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronDown, Fuel, Info, Moon, Plus, Trash2, Utensils, X } from 'lucide-react'
import { collections, destById } from '../../data/destinations.ts'
import { deriveStamps, useStore } from '../../store.ts'
import { PLACE_NOTES, bikeClassLabel, traitsOf } from '../catalog.ts'
import { addStop, canMove, canRemove, candidateStops, fmtClock, minutesOf, movePoint, recommendDeparture, removePoint, safeRangeKm } from '../engine.ts'
import { hoursLabel } from '../format.ts'
import type { Plan, PlanPoint, PlanSummary, RidePrefs } from '../types.ts'

interface Props {
  plan: Plan
  prefs: RidePrefs
  summary: PlanSummary
  activeId: string | null
  onActive: (id: string) => void
  onChange: (plan: Plan) => void
}

const passportDests = new Set(collections.flatMap((c) => c.destinationIds))

export function Itinerary({ plan, prefs, summary, activeId, onActive, onChange }: Props) {
  const rides = useStore((s) => s.rides)
  const stamped = useMemo(() => new Set(deriveStamps(rides).map((x) => x.destId)), [rides])
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [adding, setAdding] = useState('')
  const refs = useRef(new Map<string, HTMLElement>())
  const recommended = recommendDeparture(plan, prefs)

  // Selecting a marker on the map opens and scrolls to its stop.
  useEffect(() => {
    if (!activeId) return
    setOpen((o) => new Set(o).add(activeId))
    refs.current.get(activeId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [activeId])

  const idxOf = (id: string) => plan.points.findIndex((x) => x.id === id)
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const wpNumber = (pt: PlanPoint) => plan.points.slice(0, idxOf(pt.id)).filter((x) => x.kind === 'waypoint').length + 1
  const candidates = useMemo(() => candidateStops(plan), [plan])
  const kindLabel = (pt: PlanPoint) =>
    pt.kind === 'start' ? 'Start' : pt.kind === 'end' ? 'Back at start' : pt.kind === 'destination' ? (prefs.destMode === 'open' ? 'Suggested finish (flexible)' : 'Destination') : `Stop ${wpNumber(pt)} · optional`
  const badge = (pt: PlanPoint) => (pt.kind === 'start' ? 'S' : pt.kind === 'end' ? '↩' : pt.kind === 'destination' ? '★' : String(wpNumber(pt)))
  const range = safeRangeKm(prefs)
  const closed = plan.points[plan.points.length - 1]?.kind === 'end'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block shrink-0">
          <span className="mb-1 block text-xs font-semibold text-mute">Departure time (day 1)</span>
          <input type="time" className="input !w-36" value={plan.departure} onChange={(e) => e.target.value && onChange({ ...plan, departure: e.target.value })} aria-label="Departure time" />
        </label>
        <p className="min-w-0 basis-full text-xs text-mute sm:flex-1 sm:basis-0">
          Suggested: <button type="button" className="font-semibold text-accent hover:underline" onClick={() => onChange({ ...plan, departure: recommended })}>{fmtClock(minutesOf(recommended))}</button>
          {' '}— based on ride length and ghat share. Arrival times use road-routed drive times plus stops — no live traffic.
        </p>
        <div className="flex gap-3 text-xs font-semibold text-accent">
          <button type="button" onClick={() => setOpen(new Set(plan.points.map((x) => x.id)))} className="hover:underline">Expand all</button>
          <button type="button" onClick={() => setOpen(new Set())} className="hover:underline">Collapse all</button>
        </div>
      </div>

      {summary.days.map((day, di) => (
        <section key={day.day} aria-label={`Day ${day.day}`}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-1.5">
            <h3 className="text-sm font-extrabold">{summary.days.length > 1 ? `Day ${day.day}` : 'Your day'}</h3>
            <span className="text-xs text-mute">~{Math.round(day.km)} km · ~{hoursLabel(day.rideHours)} riding</span>
          </div>
          <ol className="space-y-0">
            {day.pointIds.map((id, k) => {
              const pt = plan.points[idxOf(id)]
              const d = destById(pt.destId)!
              const t = summary.timings.find((x) => x.pointId === id && x.day === day.day)
              const resume = di > 0 && k === 0
              const leg = k > 0 ? summary.legs[idxOf(id) - 1] : null
              const isOpen = open.has(id)
              const svc = summary.services.filter((s) => s.pointId === id)
              const note = PLACE_NOTES[pt.destId]
              return (
                <li key={`${day.day}-${id}`} ref={(el) => { if (el && !resume) refs.current.set(id, el) }}>
                  {leg && (
                    <div className="ml-[15px] flex items-center gap-2 border-l-2 border-dashed border-accent/40 py-2 pl-5 text-xs text-mute">
                      <span>↓ ~{leg.km} km · ~{hoursLabel(leg.hours)} · {leg.road}</span>
                      <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px]" title={leg.roads?.length ? `Main roads: ${leg.roads.join(', ')}` : undefined}>{leg.basis === 'routed' ? 'road-routed' : leg.basis === 'curated' ? 'sample route data' : 'estimate'}</span>
                      {leg.hours > 2.25 && <span className="hidden text-[11px] sm:inline">· plan a break around the halfway point</span>}
                    </div>
                  )}
                  <div className={`card flex items-start gap-3 p-3 ${activeId === id && !resume ? 'ring-2 ring-accent/60' : ''}`}>
                    <button type="button" onClick={() => onActive(id)} aria-label={`Show ${d.name} on the map`} className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white ${pt.kind === 'start' || pt.kind === 'end' ? 'bg-good' : pt.kind === 'destination' ? 'bg-ink' : 'bg-accent'}`}>{resume ? '🌙' : badge(pt)}</button>
                    <div className="min-w-0 flex-1">
                      <button type="button" aria-expanded={isOpen} onClick={() => { toggle(id); if (!resume) onActive(id) }} className="flex w-full items-start justify-between gap-2 text-left">
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-extrabold">{d.name}</span>
                          <span className="block text-xs text-mute">{resume ? 'Resume riding' : kindLabel(pt)} · {d.category}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 text-right text-xs">
                          {t && <span><span className="block font-semibold">{pt.kind === 'start' || resume ? `Depart ~${fmtClock(t.depart)}` : `~${fmtClock(t.arrive)}`}</span>{pt.dwellMin > 0 && !resume && <span className="block text-mute">stay ~{pt.dwellMin} min</span>}</span>}
                          <ChevronDown size={16} className={`text-mute transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </span>
                      </button>

                      {!resume && svc.length > 0 && (
                        <ul className="mt-2 space-y-1.5">
                          {svc.map((s) => (
                            <li key={s.key} className="flex items-start gap-2 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs text-mute">
                              {s.kind === 'fuel' ? <Fuel size={13} className="mt-0.5 shrink-0 text-[#2f6fb2]" /> : <Utensils size={13} className="mt-0.5 shrink-0 text-[#c9751b]" />}
                              <span className="flex-1">{s.note}{s.minutes > 0 && <span className="text-[11px]"> (~{s.minutes} min)</span>}</span>
                              <button type="button" aria-label={`Remove ${s.kind} suggestion`} className="rounded p-0.5 hover:bg-line hover:text-ink" onClick={() => onChange({ ...plan, dismissed: [...plan.dismissed, s.key] })}><X size={13} /></button>
                            </li>
                          ))}
                        </ul>
                      )}

                      {isOpen && !resume && (
                        <div className="mt-3 space-y-2.5 border-t border-line pt-3 text-sm">
                          <p className="text-mute">{d.blurb}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {pt.why.map((w) => <span key={w} className="tag bg-[#f3e8da] text-[#7a5428]">{w}</span>)}
                            {traitsOf(pt.destId).includes('photo') && <span className="tag bg-surface-2 text-mute">Photo spot (by place type)</span>}
                          </div>
                          {note && <p className="flex gap-1.5 text-xs text-[#8a5d00]"><Info size={13} className="mt-0.5 shrink-0" /> {note}</p>}
                          {passportDests.has(pt.destId) && pt.kind !== 'start' && pt.kind !== 'end' && (
                            <p className="text-xs text-mute">Bike Passport: {stamped.has(pt.destId) ? <strong className="text-good">already stamped</strong> : <>not stamped yet — log a ride to a route that reaches it to earn the stamp. <Link to="/explore/passport" className="text-accent hover:underline">View Passport</Link></>}</p>
                          )}
                        </div>
                      )}
                    </div>
                    {pt.kind === 'waypoint' && !resume && (
                      <div className="flex shrink-0 flex-col gap-0.5 sm:flex-row">
                        <button type="button" aria-label={`Move ${d.name} earlier`} disabled={!canMove(plan, id, -1)} onClick={() => onChange(movePoint(plan, id, -1))} className="grid h-8 w-8 place-items-center rounded-lg text-mute hover:bg-surface-2 hover:text-ink disabled:opacity-25"><ArrowUp size={15} /></button>
                        <button type="button" aria-label={`Move ${d.name} later`} disabled={!canMove(plan, id, 1)} onClick={() => onChange(movePoint(plan, id, 1))} className="grid h-8 w-8 place-items-center rounded-lg text-mute hover:bg-surface-2 hover:text-ink disabled:opacity-25"><ArrowDown size={15} /></button>
                        <button type="button" aria-label={`Remove ${d.name}`} title={canRemove(plan, prefs, id) ? 'Remove this optional stop' : 'A circular ride needs at least two waypoints'} disabled={!canRemove(plan, prefs, id)} onClick={() => onChange(removePoint(plan, prefs, id))} className="grid h-8 w-8 place-items-center rounded-lg text-mute hover:bg-[#fbe9e9] hover:text-bad disabled:opacity-25"><Trash2 size={15} /></button>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
          {day.overnightAt && (
            <p className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs text-mute">
              <Moon size={14} className="mt-0.5 shrink-0" /> Overnight in {destById(day.overnightAt)?.name}. Stays aren’t part of the prototype — book accommodation separately, and ask whether bike parking is secure.
            </p>
          )}
        </section>
      ))}

      {closed && (
        <p className="text-xs text-mute">Return: the way back to {destById(plan.points[0].destId)?.name} is estimated along the same corridor. Alternative return roads aren’t modelled yet.</p>
      )}

      <div className="card p-3.5">
        <h4 className="mb-1.5 flex items-center gap-2 text-sm font-extrabold"><Plus size={15} className="text-accent" /> Add a stop</h4>
        <div className="flex flex-wrap gap-2">
          <select className="input !w-auto min-w-0 flex-1" value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Place to add as a stop">
            <option value="">Choose a place…</option>
            {candidates.map((c) => <option key={c.destId} value={c.destId}>{destById(c.destId)!.name} (+{Math.max(0, Math.round(c.detourKm))} km detour)</option>)}
          </select>
          <button type="button" className="btn btn-primary" disabled={!adding} onClick={() => { onChange(addStop(plan, prefs, adding)); setAdding('') }}>Add stop</button>
        </div>
        <p className="mt-2 text-[11px] text-mute">You can also tap a grey place on the map. The route, distance and times update immediately from road-routed distances between BikerSpot places.</p>
      </div>

      <div className="card p-3.5">
        <h4 className="mb-1.5 flex items-center gap-2 text-sm font-extrabold"><Fuel size={15} className="text-[#2f6fb2]" /> Fuel planning</h4>
        <p className="text-xs leading-relaxed text-mute">
          A {bikeClassLabel(prefs.bikeClass).toLowerCase()} is assumed to manage about {range} km comfortably between fills. The longest stretch in this plan is ~{summary.longestFuelGapKm} km
          {summary.longestFuelGapKm > range ? ' — consider carrying extra range or adding a fuel stop.' : ', within that assumption.'} Fuel suggestions are placed in larger towns where stations are normally available; they are not verified station data, so confirm on a live map.
        </p>
      </div>
    </div>
  )
}
