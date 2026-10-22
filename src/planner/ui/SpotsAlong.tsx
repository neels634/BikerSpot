// "Spots along the way" tab of a planned ride: places near the route line that the rider can add as stops.
// The list follows the route as drawn (checked road shapes where there are any), measured from the start.
import { useEffect, useMemo, useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { destById } from '../../data/destinations.ts'
import { routeLegs, type LegShapes, type LngLat } from '../../map/geometry.ts'
import { loadLegShapes } from '../../map/legShapes.ts'
import { DETOURS, SPOT_TYPES, detourKm, offLabel, spotsAlong } from '../along.ts'
import { addStop, canRemove, removePoint } from '../engine.ts'
import type { DetourId, Plan, RidePrefs, SpotType } from '../types.ts'

const coordOf = (id: string): LngLat | undefined => { const d = destById(id); return d ? [d.lon, d.lat] : undefined }
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

export function SpotsAlong({ plan, prefs, onChange, onPrefs }: { plan: Plan; prefs: RidePrefs; onChange: (p: Plan) => void; onPrefs: (patch: Partial<RidePrefs>) => void }) {
  const [shapes, setShapes] = useState<LegShapes | null>(null)
  useEffect(() => { void loadLegShapes().then(setShapes) }, [])

  // The way out only: on a round trip the ride home passes the same places.
  const destIdx = plan.points.findIndex((p) => p.kind === 'destination')
  const outbound = plan.points.slice(0, destIdx >= 0 ? destIdx + 1 : plan.points.length)
  const startId = plan.points[0]?.destId
  const endId = outbound[outbound.length - 1]?.destId
  const legs = useMemo(() => routeLegs(outbound.map((p) => p.destId), coordOf, shapes), [outbound.map((p) => p.destId).join('>'), shapes]) // eslint-disable-line react-hooks/exhaustive-deps
  const line = useMemo(() => legs.flatMap((l, i) => (i ? l.coords.slice(1) : l.coords)), [legs])
  const estimated = legs.some((l) => !l.road)
  const types = prefs.spotTypes ?? []
  const detour = prefs.detour ?? 'short'
  const spots = useMemo(() => spotsAlong(line, { maxOffKm: detourKm(detour), types, exclude: [startId, endId].filter(Boolean) as string[] }), [line, detour, types.join(','), startId, endId]) // eslint-disable-line react-hooks/exhaustive-deps
  const onRoute = new Map(plan.points.map((p) => [p.destId, p]))

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 text-xs font-semibold text-mute">How far off the road</div>
        <div role="group" aria-label="How far off the road" className="flex flex-wrap gap-1.5">
          {DETOURS.map((d) => <button key={d.id} type="button" className="chip !flex-col !items-start !gap-0 !rounded-xl !py-1.5" aria-pressed={detour === d.id} onClick={() => onPrefs({ detour: d.id as DetourId })}>{d.label}<span className="text-[10px] opacity-70">{d.hint}</span></button>)}
        </div>
      </div>
      <div>
        <div className="mb-2 text-xs font-semibold text-mute">Kinds of places</div>
        <div role="group" aria-label="Kinds of places" className="flex flex-wrap gap-1.5">
          {SPOT_TYPES.map((t) => <button key={t.id} type="button" className="chip" aria-pressed={types.includes(t.id)} onClick={() => onPrefs({ spotTypes: toggle<SpotType>(types, t.id) })}>{t.label}</button>)}
        </div>
      </div>

      {spots.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-mute">{types.length ? `No ${types.length === SPOT_TYPES.length ? '' : 'matching '}places within ${detourKm(detour)} km of this route. Try a bigger detour or more kinds of places.` : 'Pick at least one kind of place.'}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line" aria-label="Spots along the way">
          {spots.map((sp) => {
            const pt = onRoute.get(sp.destId)
            const removable = pt && !pt.mine && canRemove(plan, prefs, pt.id)
            return (
              <li key={sp.destId} className="flex items-center gap-3 px-3.5 py-3">
                <div className="w-14 shrink-0 text-sm font-extrabold tabular-nums">{sp.atKm} km<span className="block text-[10px] font-medium text-mute">from start</span></div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{sp.approx ? '≈ ' : ''}{sp.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-mute"><span className="tag bg-surface-2 text-ink/80">{sp.category}</span> {offLabel(sp.offKm)}</div>
                </div>
                {pt?.mine ? <span className="tag shrink-0 bg-good-soft text-good-ink">Your stop</span>
                  : pt ? <button type="button" className="btn btn-primary shrink-0 !px-3 !py-1.5 text-sm" disabled={!removable} title={removable ? 'Remove this stop' : 'Part of the route'} onClick={() => removable && onChange(removePoint(plan, prefs, pt.id))}><Check size={14} /> Added</button>
                    : <button type="button" className="btn btn-ghost shrink-0 !px-3 !py-1.5 text-sm" onClick={() => onChange(addStop(plan, prefs, sp.destId))} aria-label={`Add ${sp.name} as a stop`}><Plus size={14} /> Add</button>}
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-xs text-mute">
        Places from BikerSpot’s Maharashtra place list within {detourKm(detour)} km of your route{estimated ? ' (part of the route is a straight-line estimate)' : ''}. “Off the road” is a straight-line distance, so the ride there is longer; adding a stop re-routes the ride and updates distance and time. ≈ marks an approximate pin. Tap “Added” to remove a stop again.
      </p>
    </div>
  )
}
