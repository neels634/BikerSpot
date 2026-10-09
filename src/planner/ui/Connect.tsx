// Links the planner to the rest of BikerSpot without duplicating it: organized tours live in Book Rides,
// destination stamps in Bike Passport, curated routes in the route library.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Award, CalendarDays, Library, Route as RouteIcon, Ticket } from 'lucide-react'
import { collections, destById, routes } from '../../data/destinations.ts'
import { useAllRides, useBookingStore } from '../../booking/store.ts'
import { durationLabel, inr } from '../../booking/ui.tsx'
import type { Ride } from '../../booking/types.ts'
import { deriveStamps, useStore } from '../../store.ts'
import type { Plan } from '../types.ts'

/** Organized tours whose stops or destination overlap the planned places. */
export function matchingTours(plan: Plan, rides: Ride[]): Ride[] {
  const ids = new Set(plan.points.filter((p) => p.kind !== 'start' && p.kind !== 'end').map((p) => p.destId))
  const names = [...ids].map((id) => destById(id)?.name.toLowerCase().split(' ')[0] ?? '')
  const score = (r: Ride) => {
    const stops = r.stops.filter((s) => s.destId && ids.has(s.destId)).length
    const text = `${r.destination} ${r.title}`.toLowerCase()
    return stops + names.filter((n) => n.length > 3 && text.includes(n)).length
  }
  return rides.filter((r) => r.status === 'active').map((r) => ({ r, s: score(r) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map((x) => x.r)
}

interface LibOption { id: string; km: number; minutes: number; via: string[] }

/** Route-library options to the plan's destination from its start city (library data loaded on demand). */
function useLibraryOptions(start: string, dest: string | undefined) {
  const [state, setState] = useState<{ total: number; top: LibOption[] } | null>(null)
  useEffect(() => {
    if (!dest) { setState(null); return }
    let live = true
    void import('../library.ts').then(({ routeOptionsTo }) => {
      if (!live) return
      const all = routeOptionsTo(dest, { city: start }).filter((o) => !o.passThrough)
      setState({ total: all.length, top: all.slice(0, 3).map(({ route: r }) => ({ id: r.id, km: r.km, minutes: r.minutes, via: r.stops.slice(0, -1) })) })
    })
    return () => { live = false }
  }, [start, dest])
  return state
}

export function Connect({ plan, wantsOrganized }: { plan: Plan; wantsOrganized: boolean }) {
  const rides = useAllRides()
  const loadTours = useBookingStore((s) => s.load)
  useEffect(() => { if (wantsOrganized) void loadTours() }, [wantsOrganized, loadTours])
  const tours = matchingTours(plan, rides)
  const stampRides = useStore((s) => s.rides)
  const have = new Set(deriveStamps(stampRides).map((x) => x.destId))
  const inPassport = collections.flatMap((c) => c.destinationIds)
  const passportStops = [...new Set(plan.points.filter((p) => p.kind !== 'start' && p.kind !== 'end' && inPassport.includes(p.destId)).map((p) => p.destId))]
  const start = plan.points[0].destId
  const ends = new Set(plan.points.filter((p) => p.kind !== 'start' && p.kind !== 'end').map((p) => p.destId))
  const curated = routes.filter((r) => r.from === start && (ends.has(r.to) || r.via.some((v) => ends.has(v)))).slice(0, 3)
  const destPoint = plan.points.find((p) => p.kind === 'destination')
  const lib = useLibraryOptions(start, destPoint?.destId)

  if (!wantsOrganized && tours.length === 0 && passportStops.length === 0 && curated.length === 0 && !lib?.total) return null
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2" aria-label="Connected BikerSpot features">
      {(wantsOrganized || tours.length > 0) && (
        <div className="card p-4 sm:p-5 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-lg font-extrabold"><Ticket size={18} className="text-accent" /> Organized rides on this corridor</h3>
            <Link to="/book-rides" className="flex items-center gap-1 text-sm font-semibold text-accent hover:underline">Browse all in Book Rides <ArrowRight size={14} /></Link>
          </div>
          {tours.length === 0 ? (
            <p className="text-sm text-mute">No organized rides in Book Rides match these places yet. You can still browse all organized rides there.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {tours.map((r) => (
                <Link key={r.id} to={`/book-rides/${r.id}`} className="rounded-xl border border-line bg-surface p-3 transition-colors hover:border-accent/50">
                  <div className="flex items-center justify-between gap-2"><span className="text-xs text-mute">{r.from} → {r.destination}</span></div>
                  <div className="mt-1 font-bold leading-snug">{r.title}</div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-mute"><span className="flex items-center gap-1"><RouteIcon size={12} /> {r.km} km</span><span className="flex items-center gap-1"><CalendarDays size={12} /> {durationLabel(r)}</span><span>from {inr(r.basePrice)}</span></div>
                </Link>
              ))}
            </div>
          )}
          <p className="mt-2 text-[11px] text-mute">Booking, seats and payment are handled in Book Rides — the planner only points you there.</p>
        </div>
      )}
      {passportStops.length > 0 && (
        <div className="card p-4 sm:p-5">
          <h3 className="mb-2 flex items-center gap-2 text-lg font-extrabold"><Award size={18} className="text-accent" /> Bike Passport</h3>
          <ul className="space-y-1.5 text-sm">
            {passportStops.map((id) => (
              <li key={id} className="flex items-center justify-between gap-2"><span>{destById(id)?.name}</span><span className={`tag ${have.has(id) ? 'bg-[#dff3ea] text-[#1c7a52]' : 'bg-surface-2 text-mute'}`}>{have.has(id) ? 'Stamped' : 'Not stamped yet'}</span></li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-mute">Stamps come from logged rides on routes that reach a destination. <Link to="/explore/passport" className="text-accent hover:underline">Open Bike Passport</Link></p>
        </div>
      )}
      {lib && lib.total > 0 && destPoint && (
        <div className="card p-4 sm:p-5">
          <h3 className="mb-2 flex items-center gap-2 text-lg font-extrabold"><Library size={18} className="text-accent" /> {lib.total} library route{lib.total === 1 ? '' : 's'} to {destById(destPoint.destId)?.name}</h3>
          <ul className="divide-y divide-line text-sm">
            {lib.top.map((o) => (
              <li key={o.id}><Link to={`/explore/routes/r/${o.id}`} className="flex items-center justify-between gap-2 py-2 hover:text-accent"><span className="truncate">{o.via.length ? `via ${o.via.map((v) => destById(v)?.name).slice(0, 2).join(', ')}${o.via.length > 2 ? '…' : ''}` : 'Direct'}</span><span className="shrink-0 text-xs text-mute">{Math.round(o.km)} km · {Math.floor(o.minutes / 60)} h {Math.round(o.minutes % 60)} min</span></Link></li>
            ))}
          </ul>
          <Link to={`/explore/routes/to/${destPoint.destId}?city=${start}`} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">Compare all route options <ArrowRight size={14} /></Link>
        </div>
      )}
      {curated.length > 0 && (
        <div className="card p-4 sm:p-5">
          <h3 className="mb-2 flex items-center gap-2 text-lg font-extrabold"><RouteIcon size={18} className="text-accent" /> Curated routes nearby</h3>
          <ul className="divide-y divide-line text-sm">
            {curated.map((r) => (
              <li key={r.id}><Link to={`/explore/${r.id}`} className="flex items-center justify-between gap-2 py-2 hover:text-accent"><span className="truncate">{r.name}</span><span className="shrink-0 text-xs text-mute">{r.km} km · {r.difficulty}</span></Link></li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-mute">From BikerSpot’s sample route library — logging a ride on one earns Passport stamps.</p>
        </div>
      )}
    </section>
  )
}
