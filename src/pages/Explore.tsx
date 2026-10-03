import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Bike, Bookmark, CalendarDays, Car, Clock, Crosshair, Grid2x2, ImageIcon, Info, List, Map as MapIcon, MapPin, Mountain, Navigation, Play, Plus, RotateCcw, Route as RouteIcon, Search, Share2, Star, Sun, Trophy, Utensils } from 'lucide-react'
import { RouteCard } from '../components/cards'
import { RouteMap } from '../components/RouteMap'
import { Scene } from '../components/Scene'
import { Avatar, Empty, Field, Hero, Modal, VerificationTag, fmtHours } from '../components/ui'
import { collections, destById, distanceBands, routeById, routes } from '../data/destinations'
import { bikes } from '../data/bikes'
import { deriveStamps, levelLabel, useStore } from '../store'
import type { Route } from '../data/types'
import { destPhoto } from '../data/photos'

type Quick = 'Weekend Rides' | 'One Day Trip' | 'Bike Friendly' | 'Scenic Views' | 'Low Traffic' | 'Food Stops'
const QUICK: { id: Quick; icon: React.ReactNode; test: (r: Route) => boolean }[] = [
  { id: 'Weekend Rides', icon: <CalendarDays size={14} />, test: (r) => r.categories.includes('Weekend') },
  { id: 'One Day Trip', icon: <Sun size={14} />, test: (r) => r.categories.includes('Day ride') || r.categories.includes('Short') },
  { id: 'Bike Friendly', icon: <Bike size={14} />, test: (r) => r.tags.includes('Bike Friendly') },
  { id: 'Scenic Views', icon: <Mountain size={14} />, test: (r) => r.categories.includes('Scenic') },
  { id: 'Low Traffic', icon: <Car size={14} />, test: (r) => r.tags.includes('Low Traffic') },
  { id: 'Food Stops', icon: <Utensils size={14} />, test: (r) => r.tags.includes('Food Stops') },
]
const ROADS = ['Highway', 'State road', 'Ghat road', 'Coastal road'] as const
const LOCTYPES = ['Hill station', 'Fort', 'Beach', 'Lake', 'Mountain pass', 'Forest', 'Heritage'] as const

export default function ExplorePage() {
  const s = useStore()
  const nav = useNavigate()
  const [start, setStart] = useState('pune')
  const [band, setBand] = useState('')
  const [road, setRoad] = useState('')
  const [loc, setLoc] = useState('')
  const [quick, setQuick] = useState<Quick[]>([])
  const [savedOnly, setSavedOnly] = useState(false)
  const [searched, setSearched] = useState(false)
  const [sort, setSort] = useState<'relevance' | 'shortest' | 'longest'>('relevance')
  const [view, setView] = useState<'list' | 'grid' | 'map'>('list')
  const [selected, setSelected] = useState<string | null>(null)

  const filtered = useMemo(() => {
    let l = routes.filter((r) => {
      if (start && r.from !== start) return false
      if (band) {
        const b = distanceBands.find((x) => x.id === band)!
        if (!(r.km >= b.min && r.km < b.max)) return false
      }
      if (road && r.road !== road) return false
      if (loc && destById(r.to)?.category !== loc) return false
      if (!quick.every((q) => QUICK.find((x) => x.id === q)!.test(r))) return false
      if (savedOnly && !s.savedRoutes.includes(r.id)) return false
      return true
    })
    if (sort === 'shortest') l = [...l].sort((a, b) => a.km - b.km)
    if (sort === 'longest') l = [...l].sort((a, b) => b.km - a.km)
    return l
  }, [start, band, road, loc, quick, savedOnly, sort, s.savedRoutes])

  const reset = () => {
    setStart('pune'); setBand(''); setRoad(''); setLoc(''); setQuick([]); setSavedOnly(false); setSearched(false); setSelected(null)
  }
  const toggleQuick = (q: Quick) => {
    setQuick(quick.includes(q) ? quick.filter((x) => x !== q) : [...quick, q])
    setSearched(true)
  }
  const sel = selected ? routeById(selected) : null

  return (
    <div className="space-y-6">
      <div className="relative">
        <Scene slot="hero-explore" tone="forest" className="h-64 rounded-2xl sm:h-72">
          <div className="flex h-full flex-col p-7 text-white sm:p-9">
            <div className="mb-2 text-[11px] font-semibold tracking-[.3em] text-white/85">EXPLORE · PLAN · RIDE</div>
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Find Your<br />Next Ride</h1>
            <p className="mt-2 max-w-sm text-sm text-white/90">Discover amazing routes, hidden places and unforgettable experiences around you.</p>
            <Link to="/explore/passport" className="font-script absolute right-8 top-7 hidden -rotate-6 text-3xl leading-tight text-white/95 sm:block">Discover<br />New Roads</Link>
          </div>
        </Scene>
        <form className="card relative z-10 mx-3 -mt-14 space-y-3 p-4 shadow-lg sm:mx-6" onSubmit={(e) => { e.preventDefault(); setSearched(true) }}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_auto]">
            <label className="block">
              <span className="mb-1 block text-xs font-bold">Starting Location</span>
              <span className="relative block">
                <MapPin size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <select className="input !pl-9 !pr-9" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Starting location">
                  <option value="">Anywhere</option>
                  <option value="pune">Pune</option>
                  <option value="mumbai">Mumbai</option>
                  <option value="nashik">Nashik</option>
                </select>
                <button type="button" aria-label="Use my location" title="Use my location (Pune in this prototype)" onClick={() => { setStart('pune'); s.say('Using Pune as your location (prototype)') }} className="absolute right-7 top-1/2 -translate-y-1/2 rounded p-1 text-mute hover:text-ink"><Crosshair size={15} /></button>
              </span>
            </label>
            <Sel icon={<Navigation size={15} />} label="Distance" value={band} onChange={setBand} ph="Any distance" opts={distanceBands.map((b) => ({ v: b.id, l: `${b.label} (${b.hint})` }))} />
            <Sel icon={<RouteIcon size={15} />} label="Type of Road" value={road} onChange={setRoad} ph="Any road" opts={ROADS.map((r) => ({ v: r, l: r }))} />
            <Sel icon={<Mountain size={15} />} label="Location Type" value={loc} onChange={setLoc} ph="Any location" opts={LOCTYPES.map((r) => ({ v: r, l: r }))} />
            <button className="btn btn-primary self-end !h-[42px] !px-5"><Search size={15} /> Search Routes</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-mute">Quick Filters:</span>
            {QUICK.map((q) => <button type="button" key={q.id} className="chip" aria-pressed={quick.includes(q.id)} onClick={() => toggleQuick(q.id)}>{q.icon} {q.id}</button>)}
            <button type="button" className="chip" aria-pressed={savedOnly} onClick={() => { setSavedOnly(!savedOnly); setSearched(true) }}><Bookmark size={12} /> Saved ({s.savedRoutes.length})</button>
            <button type="button" className="ml-auto flex items-center gap-1.5 text-xs font-medium text-mute hover:text-ink" onClick={reset}><RotateCcw size={13} /> Reset All</button>
          </div>
        </form>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-extrabold">Explore More</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { t: 'Popular Routes', sub: 'Handpicked by riders', hue: 24, ph: 'raigad', act: () => { setQuick([]); setSearched(true); setSort('relevance') } },
            { t: 'Scenic Roads', sub: 'Nature at its best', hue: 150, ph: 'lonavala', act: () => { setQuick(['Scenic Views']); setSearched(true) } },
            { t: 'Hidden Gems', sub: 'Offbeat destinations', hue: 190, ph: 'bhandardara', act: () => { setQuick(['Low Traffic']); setSearched(true) } },
            { t: 'Interactive Map', sub: 'Explore on map', hue: 210, ph: '', act: () => { setView('map'); setSearched(true) } },
          ].map((x) => (
            <button key={x.t} onClick={x.act} className="card flex items-center gap-3 p-2.5 text-left transition-shadow hover:shadow-md">
              <Hero hue={x.hue} photo={destPhoto(x.ph)} className="h-16 w-20 shrink-0 rounded-lg" />
              <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{x.t}</span><span className="block text-xs text-mute">{x.sub}</span></span>
              <span className="mr-1 grid h-7 w-7 place-items-center rounded-full border border-line"><ArrowRight size={14} /></span>
            </button>
          ))}
        </div>
      </section>

      <section aria-live="polite">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">Search Results {searched && <span className="text-sm font-medium text-mute">· {filtered.length} route{filtered.length === 1 ? '' : 's'}</span>}</h2>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-mute">Sort by:
              <select className="input !h-9 !w-auto !py-1 !text-xs" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="relevance">Relevance</option>
                <option value="shortest">Shortest first</option>
                <option value="longest">Longest first</option>
              </select>
            </label>
            <div className="flex overflow-hidden rounded-lg border border-line bg-surface" role="group" aria-label="View mode">
              {([['list', List], ['grid', Grid2x2], ['map', MapIcon]] as const).map(([v, Icon]) => (
                <button key={v} aria-label={`${v} view`} aria-pressed={view === v} onClick={() => setView(v)} className={`grid h-9 w-9 place-items-center ${view === v ? 'bg-[#f3e8da] text-accent' : 'text-mute hover:bg-surface-2'}`}><Icon size={16} /></button>
              ))}
            </div>
          </div>
        </div>

        {!searched ? (
          <div className="card grid place-items-center gap-1 px-6 py-14 text-center">
            <Search size={40} className="mb-2 text-ink/30" strokeWidth={1.4} />
            <div className="font-bold">Start Exploring</div>
            <p className="max-w-md text-sm text-mute">Enter your starting location and preferences to find amazing rides, scenic routes and hidden gems near you.</p>
            <button className="btn btn-primary mt-3 !px-7" onClick={() => setSearched(true)}>Search for Routes</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="card grid place-items-center gap-1 px-6 py-14 text-center">
            <div className="font-bold">No routes match these filters</div>
            <p className="text-sm text-mute">Filters combine — try removing one.</p>
            <button className="btn btn-ghost mt-3" onClick={reset}>Clear filters</button>
          </div>
        ) : view === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{filtered.map((r) => <RouteCard key={r.id} route={r} />)}</div>
        ) : view === 'list' ? (
          <div className="space-y-3">{filtered.map((r) => <RouteRow key={r.id} route={r} />)}</div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <div className="card h-[440px] overflow-hidden lg:h-[580px]"><RouteMap routes={filtered} selectedId={selected} onSelect={setSelected} /></div>
            <div className="space-y-3">
              {sel && filtered.includes(sel) ? (
                <div className="card overflow-hidden">
                  <Hero hue={destById(sel.to)!.hue} photo={destPhoto(sel.to)} className="h-28" />
                  <div className="p-4">
                    <div className="text-xl font-extrabold">{sel.name}</div>
                    <div className="text-xs text-mute">{destById(sel.from)?.name} → {destById(sel.to)?.name}</div>
                    <div className="mt-2 text-sm">{sel.km} km · ~{fmtHours(sel.hours)}</div>
                    <button className="btn btn-primary mt-3 w-full" onClick={() => nav(`/explore/${sel.id}`)}>View route</button>
                  </div>
                </div>
              ) : (
                <div className="card p-4 text-sm text-mute">Select a route line on the map to preview it.</div>
              )}
              <div className="card max-h-72 divide-y divide-line overflow-y-auto">
                {filtered.map((r) => (
                  <button key={r.id} onClick={() => setSelected(r.id)} className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm hover:bg-surface-2 ${selected === r.id ? 'bg-[#f3e8da]' : ''}`}>
                    <span className="truncate">{r.name}</span><span className="shrink-0 text-xs text-mute">{r.km} km</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <p className="mt-6 flex items-start gap-2 text-xs text-mute"><Info size={14} className="mt-0.5 shrink-0" /> Prototype map is schematic. Distances are sample road-distance estimates; production will use a licensed routing provider and show source and retrieval date.</p>
      </section>
    </div>
  )
}

function Sel({ icon, label, value, onChange, ph, opts }: { icon: React.ReactNode; label: string; value: string; onChange: (v: string) => void; ph: string; opts: { v: string; l: string }[] }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold">{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/80">{icon}</span>
        <select className={`input !pl-9 ${value ? '' : '!text-mute'}`} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
          <option value="">{ph}</option>
          {opts.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
      </span>
    </label>
  )
}

function RouteRow({ route }: { route: Route }) {
  const saved = useStore((s) => s.savedRoutes.includes(route.id))
  const toggle = useStore((s) => s.toggleSavedRoute)
  const to = destById(route.to)!
  return (
    <div className="card flex items-stretch overflow-hidden transition-shadow hover:shadow-md">
      <Link to={`/explore/${route.id}`} className="flex min-w-0 flex-1 items-stretch">
        <Hero hue={to.hue} photo={destPhoto(to.id)} className="hidden w-40 shrink-0 sm:block" />
        <div className="min-w-0 flex-1 p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {route.categories.slice(0, 2).map((c) => <span key={c} className="tag bg-[#f3e8da] text-[#7a5428]">{c}</span>)}
            <span className="tag bg-surface-2 text-mute">{route.road}</span>
          </div>
          <div className="mt-1.5 truncate text-base font-extrabold">{route.name}</div>
          <div className="text-xs text-mute">{destById(route.from)?.name} → {to.name}</div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="flex items-center gap-1.5"><RouteIcon size={14} className="text-accent" /> {route.km} km</span>
            <span className="flex items-center gap-1.5 text-mute"><Clock size={14} /> ~{fmtHours(route.hours)}</span>
            <span className="flex items-center gap-1.5 text-mute"><Mountain size={14} /> {route.difficulty}</span>
          </div>
        </div>
      </Link>
      <button onClick={() => toggle(route.id)} aria-pressed={saved} aria-label={saved ? 'Unsave route' : 'Save route'} className={`m-3 grid h-9 w-9 shrink-0 place-items-center self-center rounded-full border ${saved ? 'border-accent bg-accent text-white' : 'border-line text-mute hover:text-ink'}`}><Bookmark size={15} fill={saved ? 'currentColor' : 'none'} /></button>
    </div>
  )
}

export function PassportPage() {
  return (
    <div>
      <Link to="/explore" className="mb-3 inline-block text-sm text-mute hover:text-ink">← Back to Explore</Link>
      <h1 className="mb-1 text-3xl font-extrabold">Bike Passport</h1>
      <p className="mb-5 text-sm text-mute">Collect destination stamps as you ride Maharashtra.</p>
      <Passport />
    </div>
  )
}

export function RouteDetail() {
  const { id } = useParams()
  const route = routeById(id ?? '')
  const s = useStore()
  const nav = useNavigate()
  const [log, setLog] = useState(false)
  if (!route) return <Empty title="Route not found" action={<Link className="btn btn-primary" to="/explore">Back to Explore</Link>} />
  const from = destById(route.from)!
  const to = destById(route.to)!
  const saved = s.savedRoutes.includes(route.id)
  const stops = [from, ...route.via.map((v) => destById(v)!), to]
  const myRides = s.rides.filter((r) => r.routeId === route.id)

  return (
    <div>
      <Link to="/explore" className="mb-3 inline-block text-sm text-mute hover:text-ink">← Back to Explore</Link>
      <div className="card mb-5 overflow-hidden">
        <div className="relative h-60 sm:h-80"><RouteMap focus={route} /></div>
        <div className="p-5">
          <div className="mb-2 flex flex-wrap gap-1.5">{route.categories.map((c) => <span key={c} className="tag bg-surface-2 text-mute">{c}</span>)}</div>
          <h1 className="font-display text-4xl font-extrabold leading-none">{route.name}</h1>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-mute"><MapPin size={14} /> {from.name} → {to.name}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact icon={<RouteIcon size={15} />} label="Road distance" value={`${route.km} km`} />
            <Fact icon={<Clock size={15} />} label="Est. duration" value={`~${fmtHours(route.hours)}`} />
            <Fact icon={<Mountain size={15} />} label="Difficulty" value={route.difficulty} />
            <Fact icon={<Star size={15} />} label="Best season" value={route.bestSeason} small />
          </div>
          <p className="mt-2 text-[11px] text-mute">Estimates only — durations and road conditions are not guaranteed. Source: {route.source}.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className={`btn ${saved ? 'btn-primary' : 'btn-ghost'}`} onClick={() => s.toggleSavedRoute(route.id)} aria-pressed={saved}><Bookmark size={15} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save'}</button>
            <button className="btn btn-primary" onClick={() => setLog(true)}><Plus size={15} /> Log a ride</button>
            <button className="btn btn-ghost" onClick={() => s.say('Live ride recording needs GPS tracking — planned for a later release')}><Play size={15} /> Record</button>
            <button className="btn btn-ghost" onClick={() => nav(`/poster?route=${route.id}`)}><ImageIcon size={15} /> Make poster</button>
            <button className="btn btn-ghost" onClick={() => { navigator.clipboard?.writeText(location.href).catch(() => {}); s.say('Route link copied') }}><Share2 size={15} /> Share</button>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-2 font-display text-2xl font-bold">About this ride</h2>
            <p className="text-[15px] leading-relaxed text-mute">{route.description}</p>
            <h3 className="mb-2 mt-4 text-sm font-semibold">Highlights</h3>
            <ul className="space-y-1.5 text-sm text-mute">{route.highlights.map((h) => <li key={h} className="flex gap-2"><span className="text-accent">▸</span> {h}</li>)}</ul>
          </section>
          <section className="card p-5">
            <h2 className="mb-3 font-display text-2xl font-bold">Rider reviews</h2>
            <div className="space-y-4">
              {[
                { u: 'aarav.rides', t: 'Great surface for 80% of the route. Start before 7am to beat traffic.', r: 5 },
                { u: 'meera_moto', t: 'Lovely scenery, but check for diversions after heavy rain.', r: 4 },
              ].map((r) => (
                <div key={r.u} className="flex gap-3"><Avatar username={r.u} size={32} /><div><div className="text-sm font-semibold">@{r.u} <span className="ml-1 text-accent-2">{'★'.repeat(r.r)}</span></div><p className="text-sm text-mute">{r.t}</p></div></div>
              ))}
            </div>
          </section>
        </div>
        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-3 font-display text-xl font-bold">Stops</h2>
            <ol className="relative space-y-4 border-l border-line pl-5">
              {stops.map((d, i) => (
                <li key={d.id} className="relative">
                  <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-bg bg-accent" />
                  <div className="text-sm font-semibold">{d.name}</div>
                  <div className="text-xs text-mute">{i === 0 ? 'Start' : i === stops.length - 1 ? 'Destination' : 'Via'} · {d.category}</div>
                </li>
              ))}
            </ol>
          </section>
          <section className="card p-5">
            <h2 className="mb-3 font-display text-xl font-bold">Your rides here</h2>
            {myRides.length === 0 ? <p className="text-sm text-mute">You haven't logged this route yet.</p> : (
              <ul className="space-y-3">{myRides.map((r) => <li key={r.id}><div className="text-sm font-medium">{r.title}</div><div className="mb-1 text-xs text-mute">{new Date(r.date).toLocaleDateString('en-IN')} · {r.km} km</div><VerificationTag level={r.verification} /></li>)}</ul>
            )}
          </section>
        </div>
      </div>
      {log && <LogRide routeId={route.id} onClose={() => setLog(false)} />}
    </div>
  )
}

const Fact = ({ icon, label, value, small }: { icon: React.ReactNode; label: string; value: string; small?: boolean }) => (
  <div className="rounded-xl bg-surface-2 p-3">
    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-mute">{icon} {label}</div>
    <div className={`mt-1 font-display font-bold leading-tight ${small ? 'text-lg' : 'text-2xl'}`}>{value}</div>
  </div>
)

export function LogRide({ routeId, onClose }: { routeId?: string; onClose: () => void }) {
  const s = useStore()
  const [rid, setRid] = useState(routeId ?? routes[0].id)
  const route = routeById(rid)!
  const today = new Date().toISOString().slice(0, 10)
  const [date, setDate] = useState(today)
  const [km, setKm] = useState(String(route.km))
  const [hours, setHours] = useState('')
  const [bikeId, setBikeId] = useState(s.garage.find((g) => g.status === 'owned')?.bikeId ?? '')
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'private'>('public')
  const [title, setTitle] = useState('')
  const [err, setErr] = useState('')
  return (
    <Modal title="Log a ride" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const k = Number(km)
          if (!k || k <= 0) return setErr('Enter the distance you rode.')
          if (k > route.km * 3) return setErr(`That looks implausible for this route (${route.km} km).`)
          if (date > today) return setErr('Ride date cannot be in the future.')
          s.addRide({ routeId: rid, title: title.trim() || route.name, date: new Date(date).toISOString(), km: k, hours: hours ? Number(hours) : undefined, bikeId: bikeId || undefined, visibility })
          onClose()
        }}
      >
        {err && <div role="alert" className="text-sm text-bad">{err}</div>}
        {!routeId && (
          <Field label="Route"><select className="input" value={rid} onChange={(e) => { setRid(e.target.value); setKm(String(routeById(e.target.value)!.km)) }}>{routes.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.km} km</option>)}</select></Field>
        )}
        <Field label="Title (optional)"><input className="input" value={title} placeholder={route.name} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Date"><input type="date" className="input" max={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Distance (km)"><input type="number" min="1" className="input" value={km} onChange={(e) => setKm(e.target.value)} /></Field>
          <Field label="Hours (opt.)"><input type="number" min="0" step="0.25" className="input" value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
        </div>
        <Field label="Motorcycle">
          <select className="input" value={bikeId} onChange={(e) => setBikeId(e.target.value)}><option value="">Not specified</option>{bikes.map((b) => <option key={b.id} value={b.id}>{b.brand} {b.model}</option>)}</select>
        </Field>
        <Field label="Who can see this ride?">
          <select className="input" value={visibility} onChange={(e) => setVisibility(e.target.value as 'public')}><option value="public">Public</option><option value="followers">Followers only</option><option value="private">Only me</option></select>
        </Field>
        <div className="rounded-xl border border-warn/30 bg-[#fbf3de] p-3 text-xs text-[#7a5a10]">Manually logged rides are labelled <strong>Manual · unverified</strong>. They count toward your statistics but are never shown as GPS-verified.</div>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary">Log ride</button></div>
      </form>
    </Modal>
  )
}

export function Passport() {
  const rides = useStore((s) => s.rides)
  const stamps = deriveStamps(rides)
  const have = new Map(stamps.map((x) => [x.destId, x]))
  const [open, setOpen] = useState<string | null>(null)
  const openStamp = open ? have.get(open) : undefined
  return (
    <div>
      <div className="card mb-5 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-mute">Your Bike Passport</div>
          <div className="font-display text-4xl font-extrabold leading-none">{stamps.length} <span className="text-lg font-semibold text-mute">destination stamps</span></div>
        </div>
        <Link to="/profile?tab=badges" className="btn btn-ghost"><Trophy size={15} /> View badges</Link>
      </div>
      <div className="mb-5 flex items-start gap-2 rounded-xl border border-line bg-surface p-3 text-xs text-mute">
        <Info size={14} className="mt-0.5 shrink-0" /> Stamps unlock only from a logged, completed ride on a route that reaches the destination. Each stamp keeps the evidence level of the ride that earned it — manual rides never display as GPS-verified.
      </div>
      <div className="space-y-7">
        {collections.map((c) => {
          const got = c.destinationIds.filter((d) => have.has(d)).length
          return (
            <section key={c.id}>
              <div className="mb-2 flex items-end justify-between">
                <div><h2 className="font-display text-2xl font-bold">{c.name}</h2><p className="text-xs text-mute">{c.blurb}</p></div>
                <div className="text-sm font-semibold tabular-nums">{got}/{c.destinationIds.length}</div>
              </div>
              <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(got / c.destinationIds.length) * 100}%` }} /></div>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {c.destinationIds.map((id) => {
                  const d = destById(id)!
                  const st = have.get(id)
                  return (
                    <button key={id} onClick={() => setOpen(id)} className={`group flex flex-col items-center gap-2 rounded-2xl border p-3 text-center transition-colors ${st ? 'border-accent/40 bg-accent/5 hover:border-accent' : 'border-line bg-surface hover:border-line/80'}`}>
                      <div className={`grid h-16 w-16 place-items-center rounded-full border-2 border-dashed font-display text-xl font-extrabold ${st ? 'border-accent text-accent' : 'border-line text-mute/50'}`} style={st ? { transform: `rotate(${(d.name.length % 5) * 4 - 8}deg)` } : undefined}>
                        {d.name.slice(0, 3).toUpperCase()}
                      </div>
                      <div className="text-xs font-semibold leading-tight">{d.name}</div>
                      <div className={`text-[10px] ${st ? 'text-accent' : 'text-mute'}`}>{st ? 'Unlocked' : 'Locked'}</div>
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
      {open && (
        <Modal title={destById(open)!.name} onClose={() => setOpen(null)}>
          <p className="mb-3 text-sm text-mute">{destById(open)!.blurb}</p>
          {openStamp ? (
            <div className="space-y-2 text-sm">
              <div>Unlocked on {new Date(openStamp.date).toLocaleDateString('en-IN')}</div>
              <VerificationTag level={openStamp.level} />
              <div className="text-xs text-mute">Rule: completed ride on a route reaching this destination · evidence level: {levelLabel[openStamp.level]}</div>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="text-mute">Not yet unlocked. Ride a route to {destById(open)!.name} and log it to earn this stamp.</div>
              <div className="flex flex-wrap gap-2">{routes.filter((r) => r.to === open || r.via.includes(open)).map((r) => <Link key={r.id} to={`/explore/${r.id}`} className="chip">{r.name}</Link>)}</div>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
