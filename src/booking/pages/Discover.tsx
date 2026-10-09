import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, CalendarDays, Compass, Filter, MapPin, RotateCcw, Search, SlidersHorizontal, Users, X } from 'lucide-react'
import { Hero } from '../../components/ui'
import { Scene } from '../../components/Scene'
import { CATEGORIES, COLLECTIONS, POPULAR_DESTINATIONS, SAMPLE_ORGANIZERS, categoryLabel } from '../data.ts'
import { DURATIONS, emptyFilters, filterRides, filtersFromParams, filtersToParams, isSearching, type Filters } from '../search.ts'
import { daysUntil, nextDeparture, seatsBooked, seatsLeft } from '../service.ts'
import { useAllRides, useBookingStore } from '../store.ts'
import type { CategoryId, Difficulty, Ride } from '../types.ts'
import { BookNav, RideCard, SampleBanner, fmtShort, hueFor, inr } from '../ui.tsx'
import { useStore } from '../../store.ts'

const CITIES = ['Pune', 'Mumbai', 'Nashik', 'Chandigarh', 'Manali']

export default function DiscoverPage() {
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const f = filtersFromParams(params)
  const col = params.get('col') ?? ''
  const rides = useAllRides()
  const bookings = useBookingStore((s) => s.bookings)
  const recent = useBookingStore((s) => s.recent)
  const organizers = useBookingStore((s) => s.organizers)
  const location = useStore((s) => s.profile.location)
  const now = Date.now()
  const [showFilters, setShowFilters] = useState(false)

  const update = (patch: Partial<Filters>, keepCol = false) => {
    const p = filtersToParams({ ...f, ...patch })
    if (keepCol && col) p.set('col', col)
    setParams(p, { replace: true })
  }
  const clear = () => setParams(new URLSearchParams(), { replace: true })
  const collection = COLLECTIONS.find((c) => c.id === col)
  const searching = isSearching(f) || !!collection

  const results = useMemo(() => {
    const r = filterRides(rides, f, bookings, now)
    return collection ? r.filter((x) => collection.rideIds.includes(x.id)) : r
  }, [rides, bookings, params])

  const home = (location || '').split(',')[0].trim() || 'Pune'
  const base = useMemo(() => filterRides(rides, emptyFilters, bookings, now), [rides, bookings])
  const occupancy = (r: Ride) => { const d = nextDeparture(r, now); return d ? (d.reserved + seatsBooked(bookings, d.id)) / d.seatsTotal : 0 }
  const trending = [...base].sort((a, b) => occupancy(b) - occupancy(a)).slice(0, 6)
  const weekend = base.filter((r) => r.days <= 2 && r.from.toLowerCase() === home.toLowerCase()).slice(0, 3)
  const expeditions = base.filter((r) => r.days >= 5).slice(0, 3)
  const upcoming = base
    .flatMap((r) => r.departures.filter((d) => daysUntil(d.date, now) >= 1 && seatsLeft(d, bookings) > 0).map((d) => ({ r, d })))
    .sort((a, b) => a.d.date.localeCompare(b.d.date)).slice(0, 6)
  const recentRides = recent.map((id) => rides.find((r) => r.id === id)).filter((r): r is Ride => !!r && r.status === 'active').slice(0, 4)
  const featured = [...base].slice(0, 6)

  return (
    <div className="space-y-4">
      <BookNav />
      <div className="relative">
        <Scene slot="hero-sunset" tone="sunset" shade="left" className="h-72 rounded-2xl sm:h-80">
          <div className="flex h-full flex-col justify-start p-7 pt-9 text-white sm:p-10 sm:pt-11">
            <div className="mb-2 text-[11px] font-semibold tracking-[.3em] text-white/85">BOOK RIDES</div>
            <h1 className="max-w-md text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Your Next Ride Starts Here.</h1>
            <p className="mt-3 max-w-md text-sm text-white/90">Discover incredible routes, join experienced riders, and book unforgettable motorcycle adventures.</p>
          </div>
        </Scene>
        <SearchBar f={f} onSearch={(p) => { setParams(filtersToParams({ ...f, ...p }), { replace: true }); document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' }) }} />
      </div>
      <SampleBanner />

      <div className="rounded-2xl bg-bg p-4 sm:p-5">
        {/* categories */}
        <section aria-labelledby="cats">
          <div className="mb-3 flex items-end justify-between"><h2 id="cats" className="text-xl font-extrabold">Browse by category</h2>{f.cats.length > 0 && <button className="text-xs font-semibold text-accent hover:underline" onClick={() => update({ cats: [] })}>Clear category</button>}</div>
          <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-2 sm:grid sm:grid-cols-4 sm:overflow-visible 2xl:grid-cols-8">
            {CATEGORIES.map((c) => {
              const on = f.cats.includes(c.id)
              return (
                <button key={c.id} onClick={() => { update({ cats: on ? f.cats.filter((x) => x !== c.id) : [c.id] }); document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' }) }} aria-pressed={on}
                  className={`group relative h-28 w-36 shrink-0 overflow-hidden rounded-xl text-left transition-all sm:w-auto ${on ? 'ring-2 ring-accent ring-offset-2 ring-offset-bg' : 'hover:-translate-y-0.5 hover:shadow-md'}`}>
                  <Hero hue={c.hue} photo={c.image} className="!absolute inset-0" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2.5 text-white"><span className="block text-[13px] font-bold leading-tight">{c.label}</span><span className="block text-[10px] text-white/75">{c.blurb}</span></span>
                </button>
              )
            })}
          </div>
        </section>

        {/* results or showcase */}
        <div id="results" className="scroll-mt-20" />
        {searching ? (
          <section className="mt-7" aria-live="polite">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold">{collection ? collection.title : 'Search results'} <span className="text-sm font-medium text-mute">· {results.length} ride{results.length === 1 ? '' : 's'}</span></h2>
                {collection && <p className="text-xs text-mute">{collection.blurb}</p>}
              </div>
              <div className="flex items-center gap-2">
                <button className="btn btn-ghost lg:hidden" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}><SlidersHorizontal size={15} /> Filters</button>
                <label className="flex items-center gap-2 text-xs text-mute">Sort by
                  <select className="input !h-9 !w-auto !py-1 !text-xs" value={f.sort} onChange={(e) => update({ sort: e.target.value as Filters['sort'] }, true)}>
                    <option value="recommended">Recommended</option><option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option><option value="duration">Shortest Duration</option><option value="rating">Highest Rated</option>
                  </select>
                </label>
              </div>
            </div>
            <ActiveChips f={f} onChange={(p) => update(p, true)} onClear={clear} collection={collection?.title} onClearCollection={() => update({})} />
            <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
              <div className={`${showFilters ? 'block' : 'hidden'} lg:block`}><FilterPanel f={f} update={(p) => update(p, true)} onReset={clear} organizers={[...SAMPLE_ORGANIZERS, ...organizers]} /></div>
              <div>
                {results.length === 0 ? (
                  <div className="card grid place-items-center gap-1 px-6 py-14 text-center">
                    <Search size={38} className="mb-2 text-ink/30" strokeWidth={1.4} />
                    <div className="font-bold">No rides match these filters</div>
                    <p className="max-w-sm text-sm text-mute">Try a different date, fewer riders, or remove a filter. Sold-out departures are hidden when you ask for open seats.</p>
                    <button className="btn btn-primary mt-3" onClick={clear}><RotateCcw size={14} /> Clear all filters</button>
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{results.map((r) => <RideCard key={r.id} ride={r} />)}</div>
                )}
              </div>
            </div>
          </section>
        ) : (
          <div className="mt-8 space-y-9">
            <Section title="Featured rides" action={<button className="text-sm font-semibold text-accent hover:underline" onClick={() => update({ sort: 'rating' })}>See all rides <ArrowRight size={14} className="inline" /></button>}>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{featured.map((r) => <RideCard key={r.id} ride={r} />)}</div>
            </Section>

            <Section title="Popular destinations" sub="Select a destination to see its rides">
              <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible xl:grid-cols-6">
                {POPULAR_DESTINATIONS.map((d) => {
                  const n = base.filter((r) => `${r.destination} ${r.title} ${r.stops.map((s) => s.name).join(' ')}`.toLowerCase().includes(d.match)).length
                  return (
                    <button key={d.name} onClick={() => { update({ q: d.match }); setTimeout(() => document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' }), 30) }} className="group relative h-36 w-40 shrink-0 overflow-hidden rounded-xl text-left transition-all hover:-translate-y-0.5 hover:shadow-md sm:w-auto">
                      <Hero hue={d.hue} photo={d.image} className="!absolute inset-0" />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 text-white"><span className="block text-sm font-bold">{d.name}</span><span className="text-[11px] text-white/75">{n} ride{n === 1 ? '' : 's'}</span></span>
                    </button>
                  )
                })}
              </div>
            </Section>

            <Section title="Trending motorcycle tours" sub="Filling up fastest">
              <div className="no-scrollbar -mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2">
                {trending.map((r) => <div key={r.id} className="w-80 shrink-0 snap-start"><RideCard ride={r} compact /></div>)}
              </div>
            </Section>

            <Section title="Upcoming group rides" sub="Next departures with open seats">
              <div className="card divide-y divide-line">
                {upcoming.map(({ r, d }) => (
                  <div key={d.id} className="flex flex-wrap items-center gap-3 p-3.5">
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-center leading-tight"><span><span className="block text-[10px] font-semibold uppercase text-accent">{fmtShort(d.date).split(' ')[1]}</span><span className="block text-lg font-extrabold">{fmtShort(d.date).split(' ')[0]}</span></span></div>
                    <div className="min-w-0 flex-1"><Link to={`/book-rides/${r.id}`} className="block truncate font-bold hover:text-accent">{r.title}</Link><div className="text-xs text-mute">{r.from} → {r.destination} · {r.days} day{r.days > 1 ? 's' : ''} · {seatsLeft(d, bookings)} seats left</div></div>
                    <div className="text-right"><div className="font-extrabold">{inr(r.basePrice)}</div><div className="text-[10px] text-mute">per rider</div></div>
                    <button className="btn btn-primary !py-1.5" onClick={() => nav(`/book-rides/${r.id}/book?departure=${d.id}`)}>Book</button>
                  </div>
                ))}
              </div>
            </Section>

            {weekend.length > 0 && (
              <Section title={`Weekend rides near ${home}`} sub="Short getaways from your home city">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{weekend.map((r) => <RideCard key={r.id} ride={r} compact />)}</div>
              </Section>
            )}

            <Section title="Long-distance expeditions" sub="5 days or more">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{expeditions.map((r) => <RideCard key={r.id} ride={r} compact />)}</div>
            </Section>

            {recentRides.length > 0 && (
              <Section title="Recently viewed">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{recentRides.map((r) => <RideCard key={r.id} ride={r} compact />)}</div>
              </Section>
            )}

            <Section title="Curated collections">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {COLLECTIONS.map((c) => {
                  const first = rides.find((r) => r.id === c.rideIds[0])
                  return (
                    <button key={c.id} onClick={() => { const p = new URLSearchParams(); p.set('col', c.id); setParams(p, { replace: true }); setTimeout(() => document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' }), 30) }} className="card flex items-center gap-3 p-2.5 text-left transition-shadow hover:shadow-md">
                      <Hero hue={first ? hueFor(first) : 28} photo={first?.images[0]} className="h-16 w-20 shrink-0 rounded-lg" />
                      <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{c.title}</span><span className="block text-xs text-mute">{c.blurb} · {c.rideIds.length} rides</span></span>
                      <ArrowRight size={15} className="text-mute" />
                    </button>
                  )
                })}
              </div>
            </Section>
          </div>
        )}
      </div>
    </div>
  )
}

function Section({ title, sub, action, children }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-end justify-between gap-3"><div><h2 className="text-xl font-extrabold">{title}</h2>{sub && <p className="text-xs text-mute">{sub}</p>}</div>{action}</div>
      {children}
    </section>
  )
}

function SearchBar({ f, onSearch }: { f: Filters; onSearch: (p: Partial<Filters>) => void }) {
  const [q, setQ] = useState(f.q)
  const [from, setFrom] = useState(f.from)
  const [date, setDate] = useState(f.date)
  const [riders, setRiders] = useState(f.riders)
  const today = new Date().toISOString().slice(0, 10)
  return (
    <form className="card relative z-10 mx-3 -mt-14 p-4 shadow-lg sm:mx-6" role="search" aria-label="Search rides" onSubmit={(e) => { e.preventDefault(); onSearch({ q, from, date, riders }) }}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1fr_0.8fr_auto]">
        <Field label="Destination" icon={<MapPin size={15} />}><input className="input !pl-9" placeholder="e.g. Goa" list="dest-list" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
        <Field label="Starting location" icon={<Compass size={15} />}><input className="input !pl-9" placeholder="e.g. Pune" list="city-list" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="Ride date" icon={<CalendarDays size={15} />}><input type="date" className="input !pl-9" min={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Riders" icon={<Users size={15} />}><select className="input !pl-9" value={riders} onChange={(e) => setRiders(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} rider{n > 1 ? 's' : ''}</option>)}</select></Field>
        <button className="btn btn-primary self-end !h-[42px] !px-6"><Search size={15} /> Search</button>
      </div>
      <datalist id="dest-list">{['Goa', 'Konkan', 'Mahabaleshwar', 'Leh', 'Spiti', 'Raigad', 'Lonavala', 'Tadoba', 'Ellora'].map((d) => <option key={d} value={d} />)}</datalist>
      <datalist id="city-list">{CITIES.map((d) => <option key={d} value={d} />)}</datalist>
    </form>
  )
}
function Field({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block"><span className="mb-1 block text-xs font-bold">{label}</span><span className="relative block"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/70">{icon}</span>{children}</span></label>
  )
}

function ActiveChips({ f, onChange, onClear, collection, onClearCollection }: { f: Filters; onChange: (p: Partial<Filters>) => void; onClear: () => void; collection?: string; onClearCollection: () => void }) {
  const chips: { label: string; remove: () => void }[] = []
  if (collection) chips.push({ label: collection, remove: onClearCollection })
  if (f.q) chips.push({ label: `To: ${f.q}`, remove: () => onChange({ q: '' }) })
  if (f.from) chips.push({ label: `From: ${f.from}`, remove: () => onChange({ from: '' }) })
  if (f.date) chips.push({ label: `On/after ${f.date}`, remove: () => onChange({ date: '' }) })
  if (f.riders > 1) chips.push({ label: `${f.riders} riders`, remove: () => onChange({ riders: 1 }) })
  f.cats.forEach((c) => chips.push({ label: categoryLabel(c), remove: () => onChange({ cats: f.cats.filter((x) => x !== c) }) }))
  if (f.duration) chips.push({ label: { short: '1–2 days', mid: '3–5 days', long: '6+ days' }[f.duration], remove: () => onChange({ duration: '' }) })
  if (f.min !== null || f.max !== null) chips.push({ label: `${f.min !== null ? inr(f.min) : '₹0'} – ${f.max !== null ? inr(f.max) : 'any'}`, remove: () => onChange({ min: null, max: null }) })
  if (f.dist) chips.push({ label: { s: 'Under 400 km', m: '400–900 km', l: '900+ km' }[f.dist], remove: () => onChange({ dist: '' }) })
  f.diffs.forEach((d) => chips.push({ label: d, remove: () => onChange({ diffs: f.diffs.filter((x) => x !== d) }) }))
  if (f.group) chips.push({ label: f.group === 'solo' ? 'Solo riders welcome' : 'Group bookings', remove: () => onChange({ group: '' }) })
  if (f.org) chips.push({ label: 'Organizer filter', remove: () => onChange({ org: '' }) })
  if (f.open) chips.push({ label: 'Seats available', remove: () => onChange({ open: false }) })
  if (!chips.length) return null
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {chips.map((c) => <button key={c.label} onClick={c.remove} className="chip" aria-label={`Remove filter ${c.label}`}>{c.label} <X size={12} /></button>)}
      <button className="text-xs font-semibold text-accent hover:underline" onClick={onClear}>Clear all</button>
    </div>
  )
}

function FilterPanel({ f, update, onReset, organizers }: { f: Filters; update: (p: Partial<Filters>) => void; onReset: () => void; organizers: { id: string; name: string }[] }) {
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
  const L = ({ children }: { children: React.ReactNode }) => <div className="mb-1.5 text-xs font-bold">{children}</div>
  return (
    <aside className="card space-y-4 p-4 lg:sticky lg:top-20" aria-label="Filters">
      <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-sm font-extrabold"><Filter size={15} /> Filters</h3><button className="text-xs font-semibold text-accent hover:underline" onClick={onReset}>Reset</button></div>
      <div><L>Destination</L><input className="input !py-2" value={f.q} placeholder="Any" onChange={(e) => update({ q: e.target.value })} /></div>
      <div><L>Starting city</L><input className="input !py-2" value={f.from} placeholder="Any" onChange={(e) => update({ from: e.target.value })} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><L>Departing on/after</L><input type="date" className="input !py-2" value={f.date} onChange={(e) => update({ date: e.target.value })} /></div>
        <div><L>Riders</L><select className="input !py-2" value={f.riders} onChange={(e) => update({ riders: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
      </div>
      <div><L>Duration</L>
        <select className="input !py-2" value={f.duration} onChange={(e) => update({ duration: e.target.value as Filters['duration'] })}><option value="">Any</option>{(Object.keys(DURATIONS) as (keyof typeof DURATIONS)[]).map((k) => <option key={k} value={k}>{{ short: '1–2 days', mid: '3–5 days', long: '6+ days' }[k]}</option>)}</select></div>
      <div><L>Price per rider (₹)</L>
        <div className="grid grid-cols-2 gap-2"><input type="number" min={0} className="input !py-2" placeholder="Min" value={f.min ?? ''} onChange={(e) => update({ min: e.target.value === '' ? null : Number(e.target.value) })} /><input type="number" min={0} className="input !py-2" placeholder="Max" value={f.max ?? ''} onChange={(e) => update({ max: e.target.value === '' ? null : Number(e.target.value) })} /></div></div>
      <div><L>Distance</L>
        <select className="input !py-2" value={f.dist} onChange={(e) => update({ dist: e.target.value as Filters['dist'] })}><option value="">Any</option><option value="s">Under 400 km</option><option value="m">400 – 900 km</option><option value="l">900 km +</option></select></div>
      <div><L>Difficulty</L><div className="flex flex-wrap gap-1.5">{(['Easy', 'Moderate', 'Challenging'] as Difficulty[]).map((d) => <button key={d} className="chip" aria-pressed={f.diffs.includes(d)} onClick={() => update({ diffs: toggle(f.diffs, d) })}>{d}</button>)}</div></div>
      <div><L>Ride category</L><div className="flex flex-wrap gap-1.5">{CATEGORIES.map((c) => <button key={c.id} className="chip" aria-pressed={f.cats.includes(c.id as CategoryId)} onClick={() => update({ cats: toggle(f.cats, c.id) })}>{c.label}</button>)}</div></div>
      <div><L>Joining as</L>
        <div className="space-y-1 text-sm">{([['', 'Any'], ['solo', 'Solo riders welcome'], ['group', 'Group bookings']] as const).map(([v, l]) => <label key={v} className="flex items-center gap-2"><input type="radio" name="group" className="accent-[#b2814f]" checked={f.group === v} onChange={() => update({ group: v })} /> {l}</label>)}</div></div>
      <div><L>Organizer</L><select className="input !py-2" value={f.org} onChange={(e) => update({ org: e.target.value })}><option value="">Any organizer</option>{organizers.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#b2814f]" checked={f.open} onChange={(e) => update({ open: e.target.checked })} /> Only rides with open seats</label>
    </aside>
  )
}

