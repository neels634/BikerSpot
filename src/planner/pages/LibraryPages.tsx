// Route library pages (lazy-loaded): browse the 1,000 routes, compare every route option to one destination,
// and open one route with a full timed itinerary built by the planner engine.
//   /explore/routes                 browse by destination or search all routes
//   /explore/routes/to/:destId      all route options that reach one destination
//   /explore/routes/r/:routeId      one route: map, timed itinerary, alternatives, open in planner
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, Clock, Flag, Fuel, Image as ImageIcon, Info, MapPin, Mountain, Moon, Route as RouteIcon, Search, Share2, Sparkles, TriangleAlert, Utensils } from 'lucide-react'
import { Empty } from '../../components/ui.tsx'
import { destById } from '../../data/destinations.ts'
import { PLACE_META } from '../../data/library/places.ts'
import { useStore } from '../../store.ts'
import { PLACE_NOTES } from '../catalog.ts'
import { fmtClock, minutesOf, recommendDeparture } from '../engine.ts'
import { hoursLabel } from '../format.ts'
import {
  LIBRARY_DIFFICULTIES, corridorsOf, destinationOf, emptyLibraryFilters, filterLibrary, fmtDuration, itineraryFor,
  libraryDestinations, libraryRouteById, libraryRoutes, routeOptionsTo,
  type LibraryFilters, type LibraryRoute, type OptionSort,
} from '../library.ts'
import { defaultPrefs } from '../store.ts'
import { PlannerMapView } from '../ui/PlannerMapView.tsx'

const CITIES = [{ id: 'pune', label: 'Pune' }, { id: 'mumbai', label: 'Mumbai' }, { id: 'nashik', label: 'Nashik' }]
const nameOf = (id: string) => destById(id)?.name ?? id
const DIFF_TONE: Record<string, string> = { Easy: 'bg-good-soft text-good-ink', Moderate: 'bg-warn-soft text-warn-ink', 'Moderate–Advanced': 'bg-bad-soft text-bad-ink' }

function DataNote() {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-xs text-mute">
      <Info size={14} className="mt-0.5 shrink-0 text-accent" />
      <span>
        Distances are <strong className="text-ink">road-routed on OpenStreetMap</strong> (OSRM) between geocoded stops; legs were checked so they avoid roads
        closed to two-wheelers (Mumbai–Pune Expressway, Atal Setu, Eastern Freeway, sea links). Ride times are engine drive times with
        <strong className="text-ink"> no traffic and no stops</strong>. Stops marked ≈ are pinned to the nearest named place. No live closures or weather — check before you ride.
      </span>
    </div>
  )
}

const DiffTag = ({ d }: { d: string }) => <span className={`tag ${DIFF_TONE[d] ?? 'bg-surface-2 text-mute'}`}>{d}</span>

function StopChain({ r, highlight }: { r: LibraryRoute; highlight?: string }) {
  const seq = [r.city, ...r.stops]
  return (
    <p className="text-sm leading-relaxed text-mute">
      {seq.map((id, i) => (
        <span key={`${id}-${i}`}>
          {i > 0 && <span className="mx-1 text-line">→</span>}
          <span className={id === highlight ? 'font-semibold text-ink' : i === seq.length - 1 ? 'font-semibold text-ink' : ''}>{nameOf(id)}</span>
          {r.approximate.includes(id) && <span title="Approximate location" className="ml-0.5 text-[10px] text-warn">≈</span>}
        </span>
      ))}
    </p>
  )
}

function RouteCard({ r, highlight, tag }: { r: LibraryRoute; highlight?: string; tag?: string }) {
  return (
    <Link to={`/explore/routes/r/${r.id}`} className="card block p-4 transition-colors hover:border-accent/50">
      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] text-mute">
        <span className="font-mono">{r.id}</span><span>·</span><span>{nameOf(r.city)}</span><span>·</span><span>{r.corridor}</span>
        {tag && <span className="tag bg-accent/10 text-accent">{tag}</span>}
      </div>
      <StopChain r={r} highlight={highlight} />
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="flex items-center gap-1 font-semibold"><RouteIcon size={14} className="text-accent" /> {Math.round(r.km)} km</span>
        <span className="flex items-center gap-1"><Clock size={14} className="text-mute" /> {fmtDuration(r.minutes)}</span>
        <span className="text-mute">{r.stops.length} stop{r.stops.length === 1 ? '' : 's'}</span>
        <DiffTag d={r.difficulty} />
        <span className="text-xs text-mute">{r.theme}</span>
        {r.legs.some((l) => l.longWayRound) && <span className="tag bg-surface-2 text-mute" title="At least one leg goes far around a ghat or reservoir">long way round</span>}
      </div>
    </Link>
  )
}

function LibNav({ active }: { active: 'library' | 'planner' }) {
  const base = 'rounded-full px-4 py-1.5 text-sm font-semibold transition-colors'
  return (
    <nav aria-label="Ride planning sections" className="mb-4 flex flex-wrap gap-1.5">
      <Link to="/explore" className={`${base} ${active === 'planner' ? 'bg-accent text-white' : 'bg-surface-2 text-ink/75 hover:bg-line'}`}><Sparkles size={13} className="mr-1 inline" />AI Ride Planner</Link>
      <Link to="/explore/routes" className={`${base} ${active === 'library' ? 'bg-accent text-white' : 'bg-surface-2 text-ink/75 hover:bg-line'}`}>Route library</Link>
      <Link to="/explore/passport" className={`${base} bg-surface-2 text-ink/75 hover:bg-line`}>Bike Passport</Link>
    </nav>
  )
}

/* ---------------- /explore/routes ---------------- */

export function RouteLibraryPage() {
  const [params, setParams] = useSearchParams()
  const city = params.get('city') ?? ''
  const mode = params.get('view') === 'all' ? 'all' : 'dest'
  const set = (patch: Record<string, string>) => { const p = new URLSearchParams(params); for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k) } setParams(p, { replace: true }) }
  const [f, setF] = useState<LibraryFilters>(emptyLibraryFilters)
  const [shown, setShown] = useState(30)
  const [destQ, setDestQ] = useState('')
  const all = libraryRoutes()
  const results = useMemo(() => filterLibrary({ ...f, city }), [f, city])
  const dests = useMemo(() => libraryDestinations(city || undefined).filter((d) => !destQ || nameOf(d.destId).toLowerCase().includes(destQ.toLowerCase())), [city, destQ])
  const corridors = corridorsOf(city || undefined)

  return (
    <div>
      <LibNav active="library" />
      <h1 className="font-display text-4xl font-extrabold leading-none">Route library</h1>
      <p className="mt-1.5 text-sm text-mute">{all.length.toLocaleString('en-IN')} motorcycle routes from Pune, Mumbai and Nashik · {libraryDestinations().length} destinations · every distance road-routed</p>
      <div className="my-4"><DataNote /></div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className="chip" aria-pressed={!city} onClick={() => set({ city: '' })}>All cities · {all.length}</button>
        {CITIES.map((c) => (
          <button key={c.id} className="chip" aria-pressed={city === c.id} onClick={() => set({ city: c.id })}>{c.label} · {all.filter((r) => r.city === c.id).length}</button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" />
        <button className="chip" aria-pressed={mode === 'dest'} onClick={() => set({ view: '' })}>By destination</button>
        <button className="chip" aria-pressed={mode === 'all'} onClick={() => set({ view: 'all' })}>All routes</button>
      </div>

      {mode === 'dest' ? (
        <>
          <div className="relative mb-3 max-w-sm">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
            <input className="input !pl-9" placeholder="Find a destination" value={destQ} onChange={(e) => setDestQ(e.target.value)} aria-label="Find a destination" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {dests.map((d) => {
              const dest = destById(d.destId)
              return (
                <Link key={d.destId} to={`/explore/routes/to/${d.destId}${city ? `?city=${city}` : ''}`} className="card flex items-center justify-between gap-3 p-4 transition-colors hover:border-accent/50">
                  <div className="min-w-0">
                    <div className="truncate font-bold">{dest?.name}</div>
                    <div className="text-xs text-mute">{dest?.category} · {dest?.district}</div>
                  </div>
                  <div className="shrink-0 text-right text-sm">
                    <div className="font-semibold text-accent">{d.count} route{d.count === 1 ? '' : 's'}</div>
                    <div className="text-xs text-mute">from {Math.round(d.shortestKm)} km</div>
                  </div>
                </Link>
              )
            })}
          </div>
          {dests.length === 0 && <Empty title="No destination matches" hint="Try another name or city." />}
        </>
      ) : (
        <>
          <div className="mb-3 grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr]">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
              <input className="input !pl-9" placeholder="Search places, themes or route ID" value={f.q} onChange={(e) => { setF({ ...f, q: e.target.value }); setShown(30) }} aria-label="Search routes" />
            </div>
            <select className="input" value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value })} aria-label="Difficulty">
              <option value="">Any difficulty</option>
              {LIBRARY_DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select className="input" value={f.corridor} onChange={(e) => setF({ ...f, corridor: e.target.value })} aria-label="Corridor">
              <option value="">Any corridor</option>
              {corridors.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="input" value={f.maxKm ?? ''} onChange={(e) => setF({ ...f, maxKm: e.target.value ? Number(e.target.value) : null })} aria-label="Maximum distance">
              <option value="">Any distance</option>
              {[50, 100, 150, 200, 300].map((k) => <option key={k} value={k}>Up to {k} km</option>)}
            </select>
          </div>
          <p className="mb-3 text-sm text-mute">{results.length.toLocaleString('en-IN')} route{results.length === 1 ? '' : 's'}</p>
          <div className="grid gap-3 lg:grid-cols-2">{results.slice(0, shown).map((r) => <RouteCard key={r.id} r={r} />)}</div>
          {results.length > shown && <div className="mt-4 text-center"><button className="btn btn-ghost" onClick={() => setShown(shown + 30)}>Show more ({results.length - shown} left)</button></div>}
          {results.length === 0 && <Empty title="No routes match" hint="Clear a filter or search for another place." action={<button className="btn btn-primary" onClick={() => setF(emptyLibraryFilters)}>Clear filters</button>} />}
        </>
      )}
    </div>
  )
}

/* ---------------- /explore/routes/to/:destId ---------------- */

export function RouteOptionsPage() {
  const { destId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const dest = destById(destId)
  const [sort, setSort] = useState<OptionSort>('distance')
  const [showPass, setShowPass] = useState(false)
  const anyCity = routeOptionsTo(destId)
  const cities = CITIES.filter((c) => anyCity.some((o) => o.route.city === c.id))
  const city = params.get('city') && cities.some((c) => c.id === params.get('city')) ? params.get('city')! : cities[0]?.id ?? ''
  const options = useMemo(() => routeOptionsTo(destId, { city, sort }), [destId, city, sort])
  const ending = options.filter((o) => !o.passThrough).map((o) => o.route)
  const passing = options.filter((o) => o.passThrough).map((o) => o.route)
  const [selected, setSelected] = useState<string | null>(null)
  const sel = ending.find((r) => r.id === selected) ?? ending[0] ?? passing[0]
  const base = useMemo(() => defaultPrefs(), [])
  const selItin = useMemo(() => (sel ? itineraryFor(sel, base) : null), [sel, base])

  if (!dest || anyCity.length === 0) return <Empty title="No library routes to this place" action={<Link className="btn btn-primary" to="/explore/routes">Back to Route library</Link>} />

  const shortest = [...ending].sort((a, b) => a.km - b.km)[0]
  const fastest = [...ending].sort((a, b) => a.minutes - b.minutes)[0]
  const most = [...ending].sort((a, b) => b.stops.length - a.stops.length || a.km - b.km)[0]
  const picks = [{ label: 'Shortest', r: shortest }, { label: 'Fastest', r: fastest }, { label: 'Most stops', r: most }].filter((p) => p.r)
  const meta = PLACE_META[destId]
  const note = PLACE_NOTES[destId]

  return (
    <div>
      <LibNav active="library" />
      <Link to={`/explore/routes${city ? `?city=${city}` : ''}`} className="mb-3 inline-block text-sm text-mute hover:text-ink">← All destinations</Link>
      <h1 className="font-display text-4xl font-extrabold leading-none">Route options to {dest.name}</h1>
      <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-mute"><MapPin size={14} /> {dest.category} · {dest.district} district{meta?.conf === 'anchor' || meta?.conf === 'region' ? ' · location approximate' : ''}</p>
      {note && <p className="mt-2 flex items-start gap-1.5 text-sm text-mute"><Info size={14} className="mt-0.5 shrink-0 text-accent" /> {note}</p>}

      <div className="my-4 flex flex-wrap items-center gap-2">
        {cities.map((c) => (
          <button key={c.id} className="chip" aria-pressed={city === c.id} onClick={() => { setSelected(null); setParams({ city: c.id }, { replace: true }) }}>
            From {c.label} · {anyCity.filter((o) => o.route.city === c.id && !o.passThrough).length}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" />
        <label className="flex items-center gap-2 text-sm text-mute">Sort by
          <select className="input !h-9 !w-auto !py-0" value={sort} onChange={(e) => setSort(e.target.value as OptionSort)}>
            <option value="distance">Distance</option><option value="time">Ride time</option><option value="stops">Fewest stops</option>
          </select>
        </label>
      </div>

      {sel && selItin && (
        <div className="card mb-5 overflow-hidden">
          <div className="h-64 sm:h-80">
            <PlannerMapView
              points={selItin.plan.points}
              alternatives={ending.filter((r) => r.id !== sel.id).slice(0, 6).map((r) => ({ id: r.id, label: r.id, destIds: [r.city, ...r.stops] }))}
              services={[]}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
            <div className="min-w-0"><div className="text-xs text-mute">Showing <span className="font-mono">{sel.id}</span> · dashed lines are other options</div><StopChain r={sel} highlight={destId} /></div>
            <Link to={`/explore/routes/r/${sel.id}`} className="btn btn-primary shrink-0">Full itinerary <ArrowRight size={15} /></Link>
          </div>
        </div>
      )}

      {picks.length > 0 && (
        <section className="card mb-5 overflow-x-auto p-4 sm:p-5">
          <h2 className="mb-3 font-display text-2xl font-bold">Compare the main options</h2>
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead><tr className="text-xs uppercase tracking-wider text-mute"><th className="pb-2 pr-3 font-semibold" /> {picks.map((p) => <th key={p.label} className="pb-2 pr-3 font-semibold">{p.label}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              <tr><td className="py-2 pr-3 text-mute">Route</td>{picks.map((p) => <td key={p.label} className="py-2 pr-3"><Link className="font-mono text-accent hover:underline" to={`/explore/routes/r/${p.r.id}`}>{p.r.id}</Link></td>)}</tr>
              <tr><td className="py-2 pr-3 text-mute">Distance</td>{picks.map((p) => <td key={p.label} className="py-2 pr-3 font-semibold">{Math.round(p.r.km)} km</td>)}</tr>
              <tr><td className="py-2 pr-3 text-mute">Ride time</td>{picks.map((p) => <td key={p.label} className="py-2 pr-3">{fmtDuration(p.r.minutes)}</td>)}</tr>
              <tr><td className="py-2 pr-3 text-mute">Stops</td>{picks.map((p) => <td key={p.label} className="py-2 pr-3">{p.r.stops.slice(0, -1).map(nameOf).join(', ') || 'Direct'}</td>)}</tr>
              <tr><td className="py-2 pr-3 text-mute">Difficulty</td>{picks.map((p) => <td key={p.label} className="py-2 pr-3"><DiffTag d={p.r.difficulty} /></td>)}</tr>
              <tr><td className="py-2 pr-3 text-mute">Season</td>{picks.map((p) => <td key={p.label} className="py-2 pr-3 text-mute">{p.r.season}</td>)}</tr>
            </tbody>
          </table>
        </section>
      )}

      <h2 className="mb-2 font-display text-2xl font-bold">{ending.length} route{ending.length === 1 ? '' : 's'} ending at {dest.name}</h2>
      <div className="grid gap-3 lg:grid-cols-2">
        {ending.map((r) => (
          <div key={r.id} onMouseEnter={() => setSelected(r.id)} onFocus={() => setSelected(r.id)}>
            <RouteCard r={r} highlight={destId} tag={r === shortest ? 'Shortest' : r === fastest ? 'Fastest' : undefined} />
          </div>
        ))}
      </div>
      {ending.length === 0 && <p className="text-sm text-mute">No route from this city ends here — see the routes passing through below.</p>}

      {passing.length > 0 && (
        <div className="mt-6">
          <button className="btn btn-ghost" onClick={() => setShowPass(!showPass)} aria-expanded={showPass}>{showPass ? 'Hide' : 'Show'} {passing.length} route{passing.length === 1 ? '' : 's'} passing through {dest.name}</button>
          {showPass && <div className="mt-3 grid gap-3 lg:grid-cols-2">{passing.map((r) => <RouteCard key={r.id} r={r} highlight={destId} tag="Passes through" />)}</div>}
        </div>
      )}
    </div>
  )
}

/* ---------------- /explore/routes/r/:routeId ---------------- */

export function LibraryRouteDetailPage() {
  const { routeId = '' } = useParams()
  const route = libraryRouteById(routeId)
  const s = useStore()
  const nav = useNavigate()
  const base = useMemo(() => defaultPrefs(), [])
  const [departure, setDeparture] = useState<string | null>(null)
  const itin = useMemo(() => (route ? itineraryFor(route, base, departure ?? '07:00') : null), [route, base, departure])
  if (!route || !itin) return <Empty title="Route not found" action={<Link className="btn btn-primary" to="/explore/routes">Back to Route library</Link>} />

  const { plan, prefs, summary } = itin
  const destId = destinationOf(route)
  const dep = departure ?? plan.departure
  const suggested = recommendDeparture(plan, prefs)
  const alts = routeOptionsTo(destId, { city: route.city }).filter((o) => !o.passThrough && o.route.id !== route.id).slice(0, 5)
  const timing = new Map(summary.timings.map((t) => [t.pointId, t]))
  const svcAt = (pid: string) => summary.services.filter((x) => x.pointId === pid)
  const overnight = new Set(summary.days.filter((d) => d.overnightAt).map((d) => d.pointIds[d.pointIds.length - 1]))
  const dwellTotal = summary.totalHours * 60 - route.minutes

  return (
    <div>
      <LibNav active="library" />
      <Link to={`/explore/routes/to/${destId}?city=${route.city}`} className="mb-3 inline-block text-sm text-mute hover:text-ink">← All route options to {nameOf(destId)}</Link>
      <div className="card mb-5 overflow-hidden">
        <div className="h-64 sm:h-80"><PlannerMapView points={plan.points} services={summary.services} /></div>
        <div className="p-5">
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-mute"><span className="font-mono">{route.id}</span><span>·</span><span>{route.corridor}</span><span>·</span><span>{route.theme}</span></div>
          <h1 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">{nameOf(route.city)} → {nameOf(destId)}</h1>
          <div className="mt-1"><StopChain r={route} /></div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Fact icon={<RouteIcon size={15} />} label="Road distance" value={`${Math.round(route.km)} km`} sub="one way, road-routed" />
            <Fact icon={<Clock size={15} />} label="Riding time" value={fmtDuration(route.minutes)} sub="engine time, no traffic" />
            <Fact icon={<Flag size={15} />} label="With stops" value={`~${hoursLabel(summary.totalHours)}`} sub={`+${fmtDuration(Math.max(0, dwellTotal))} stops & breaks`} />
            <Fact icon={<Mountain size={15} />} label="Difficulty" value={route.difficulty} sub="route-list rating (the planner rates per rider)" small />
            <Fact icon={<Sparkles size={15} />} label="Best season" value={route.season} small />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => nav(`/explore?route=${route.id}`)}><Sparkles size={15} /> Open in AI Ride Planner</button>
            <button className="btn btn-ghost" onClick={() => { navigator.clipboard?.writeText(location.href).then(() => s.say('Route link copied'), () => s.say('Couldn’t copy — copy the address bar instead')) }}><Share2 size={15} /> Share</button>
            <Link className="btn btn-ghost" to={`/poster?lib=${route.id}`}><ImageIcon size={15} /> Make poster</Link>
          </div>
          <p className="mt-2 text-[11px] text-mute">Open in the planner to edit stops, save, share or post this ride.</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <section className="card p-5">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-2xl font-bold">Itinerary</h2>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-mute">Departure</span>
              <input type="time" className="input !w-36" value={dep} onChange={(e) => e.target.value && setDeparture(e.target.value)} aria-label="Departure time" />
            </label>
          </div>
          <p className="-mt-2 mb-4 text-xs text-mute">Suggested departure: <button className="font-semibold text-accent hover:underline" onClick={() => setDeparture(suggested)}>{fmtClock(minutesOf(suggested))}</button>. Stop times assume {prefs.experience} riding limits; arrival times add road-routed drive time and planned stops.</p>
          <ol className="relative space-y-0">
            {plan.points.map((pt, i) => {
              const t = timing.get(pt.id)
              const legOut = summary.legs[i]
              const routeLeg = route.legs[i]
              const svc = svcAt(pt.id)
              const isLast = i === plan.points.length - 1
              const approx = route.approximate.includes(pt.destId)
              const d = destById(pt.destId)
              return (
                <li key={pt.id} className="relative pl-8">
                  {!isLast && <span className="absolute left-[11px] top-6 h-full w-px bg-line" aria-hidden />}
                  <span className={`absolute left-0 top-0.5 grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold text-white ${pt.kind === 'start' ? 'bg-ink' : pt.kind === 'destination' ? 'bg-accent' : 'bg-mute'}`}>{pt.kind === 'start' ? 'S' : pt.kind === 'destination' ? '★' : i}</span>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-bold">{d?.name}{approx && <span className="ml-1 text-xs font-normal text-warn" title="Approximate location">≈ approx.</span>}</div>
                    {t && <div className="text-sm tabular-nums text-mute">{i === 0 ? `Depart ${fmtClock(t.depart)}` : isLast ? `Arrive ${fmtClock(t.arrive)}` : `${fmtClock(t.arrive)} – ${fmtClock(t.depart)}`}{t.day > 1 ? ` · day ${t.day}` : ''}</div>}
                  </div>
                  <div className="text-xs text-mute">{pt.kind === 'start' ? 'Start' : pt.kind === 'destination' ? 'Destination' : 'Stop'} · {d?.category}{pt.dwellMin ? ` · ~${pt.dwellMin} min stop` : ''}</div>
                  {svc.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1.5">{svc.map((x) => <span key={x.key} className="tag bg-surface-2 text-mute">{x.kind === 'fuel' ? <Fuel size={11} className="mr-1 inline" /> : <Utensils size={11} className="mr-1 inline" />}{x.note}</span>)}</div>
                  )}
                  {PLACE_NOTES[pt.destId] && pt.kind !== 'start' && <p className="mt-1 text-xs text-mute">{PLACE_NOTES[pt.destId]}</p>}
                  {overnight.has(pt.id) && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-accent"><Moon size={12} /> Overnight halt suggested here</p>}
                  {!isLast && legOut && routeLeg && (
                    <div className="my-3 rounded-lg bg-surface-2 px-3 py-2 text-xs text-mute">
                      {routeLeg.km < 0.5
                        ? <span className="font-semibold text-ink">Same area — both stops are pinned to the same point (exact spot not mapped)</span>
                        : <><span className="font-semibold text-ink">{routeLeg.km.toFixed(1)} km</span> · {fmtDuration(routeLeg.minutes)} riding</>}
                      {routeLeg.roads.length > 0 && <> · via {routeLeg.roads.slice(0, 3).join(', ')}</>}
                      {routeLeg.via.length > 0 && <span className="block text-[11px]">Routed via {routeLeg.via.join(' → ')} to stay on roads open to two-wheelers.</span>}
                      {routeLeg.longWayRound && <span className="block text-[11px] text-ink">Long way round: {routeLeg.km.toFixed(0)} km by road vs ~{routeLeg.straightKm.toFixed(0)} km in a straight line — the road goes around the ghat or reservoir.</span>}
                      {routeLeg.restricted && <span className="block font-semibold text-bad">Could not avoid a road closed to two-wheelers — check this leg manually.</span>}
                    </div>
                  )}
                  {isLast && <div className="pb-1" />}
                </li>
              )
            })}
          </ol>
        </section>

        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold"><TriangleAlert size={17} className="text-warn" /> Before you ride</h2>
            <ul className="space-y-2 text-sm text-mute">
              <li>Use a motorcycle-permitted road; check live closures, weather, access restrictions and local rules before riding.</li>
              {summary.warnings.filter((w) => !w.text.startsWith('Distances come from')).map((w) => <li key={w.text} className={w.level === 'caution' ? 'text-ink' : ''}>{w.text}</li>)}
              {route.approximate.length > 0 && <li>≈ {route.approximate.map(nameOf).join(', ')}: pinned to the nearest named place, so leg distances there are approximate (± a few km).</li>}
            </ul>
          </section>
          <section className="card p-5">
            <h2 className="mb-2 font-display text-xl font-bold">Other options to {nameOf(destId)}</h2>
            {alts.length === 0 ? <p className="text-sm text-mute">This is the only route from {nameOf(route.city)} that ends here.</p> : (
              <ul className="divide-y divide-line text-sm">
                {alts.map(({ route: r }) => (
                  <li key={r.id}><Link to={`/explore/routes/r/${r.id}`} className="block py-2 hover:text-accent"><span className="font-mono text-xs text-mute">{r.id}</span> · {r.stops.length - 1 ? `via ${r.stops.slice(0, -1).map(nameOf).slice(0, 2).join(', ')}${r.stops.length > 3 ? '…' : ''}` : 'direct'}<span className="block text-xs text-mute">{Math.round(r.km)} km · {fmtDuration(r.minutes)} · {r.difficulty}</span></Link></li>
                ))}
              </ul>
            )}
            <Link to={`/explore/routes/to/${destId}?city=${route.city}`} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">Compare all options <ArrowRight size={14} /></Link>
          </section>
          <DataNote />
        </div>
      </div>
    </div>
  )
}

const Fact = ({ icon, label, value, sub, small }: { icon: React.ReactNode; label: string; value: string; sub?: string; small?: boolean }) => (
  <div className="rounded-xl bg-surface-2 p-3">
    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-mute">{icon} {label}</div>
    <div className={`mt-1 font-display font-bold leading-tight ${small ? 'text-base' : 'text-2xl'}`}>{value}</div>
    {sub && <div className="mt-0.5 text-[10px] text-mute">{sub}</div>}
  </div>
)
