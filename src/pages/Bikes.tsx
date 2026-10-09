import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bike as BikeIcon, Check, ChevronLeft, ChevronRight, GitCompareArrows, Heart, Info, RotateCcw, Search, ThumbsDown, ThumbsUp, Users, X } from 'lucide-react'
import { BikeCard } from '../components/cards'
import { BikeArt, BrandBadge } from '../components/Scene'
import { Empty, Hero, PageHeader, Tabs } from '../components/ui'
import { bikeById, bikes } from '../data/bikes'
import { useCommunity } from '../community/store'
import type { Bike } from '../data/types'
import { bikePhoto, slotPhoto } from '../data/photos'
import { useStore } from '../store'

const TABS = ['All Bikes', 'Sports', 'Naked', 'Adventure', 'Touring', 'Cruiser', 'Scrambler', 'Retro', 'Off-road', 'Electric'] as const
const CC = [
  { id: 'a', l: 'Up to 150 cc', min: 0, max: 150 }, { id: 'b', l: '150 – 250 cc', min: 150, max: 250 }, { id: 'c', l: '250 – 400 cc', min: 250, max: 400 },
  { id: 'd', l: '400 – 650 cc', min: 400, max: 650 }, { id: 'e', l: '650 cc +', min: 650, max: 9999 },
]
const PRICE = [
  { id: 'a', l: 'Under ₹1.5 Lakh', min: 0, max: 1.5 }, { id: 'b', l: '₹1.5 – 2.5 Lakh', min: 1.5, max: 2.5 }, { id: 'c', l: '₹2.5 – 3.5 Lakh', min: 2.5, max: 3.5 }, { id: 'd', l: '₹3.5 Lakh +', min: 3.5, max: 99 },
]

export default function BikesPage() {
  const s = useStore()
  const [brand, setBrand] = useState('')
  const [cc, setCc] = useState('')
  const [type, setType] = useState('')
  const [price, setPrice] = useState('')
  const [cat, setCat] = useState<(typeof TABS)[number]>('All Bikes')
  const [sort, setSort] = useState('popularity')
  const [wish, setWish] = useState(false)
  const [selId, setSelId] = useState('himalayan-450')
  const [dtab, setDtab] = useState<'Overview' | 'Specs' | 'Pros & Cons' | 'Images' | 'Reviews'>('Overview')
  const resultsRef = useRef<HTMLDivElement>(null)
  const brands = [...new Set(bikes.map((b) => b.brand))]
  const types = [...new Set(bikes.map((b) => b.category))]

  const list = useMemo(() => {
    let l = bikes.filter((b) => {
      if (brand && b.brand !== brand) return false
      if (cc) { const r = CC.find((x) => x.id === cc)!; if (!(b.cc >= r.min && b.cc < r.max)) return false }
      if (type && b.category !== type) return false
      if (price) { const r = PRICE.find((x) => x.id === price)!; if (b.priceLakh === null || !(b.priceLakh >= r.min && b.priceLakh < r.max)) return false }
      if (cat !== 'All Bikes' && b.category.toLowerCase() !== cat.toLowerCase()) return false
      if (wish && !s.favBikes.includes(b.id)) return false
      return true
    })
    if (sort === 'price') l = [...l].sort((a, b) => (a.priceLakh ?? 99) - (b.priceLakh ?? 99))
    if (sort === 'power') l = [...l].sort((a, b) => (b.bhp ?? 0) - (a.bhp ?? 0))
    if (sort === 'cc') l = [...l].sort((a, b) => b.cc - a.cc)
    return l
  }, [brand, cc, type, price, cat, sort, wish, s.favBikes])

  const sel = list.find((b) => b.id === selId) ?? list[0]
  const idx = sel ? list.indexOf(sel) : -1
  const step = (d: number) => { if (list.length) { setSelId(list[(idx + d + list.length) % list.length].id); setDtab('Overview') } }
  const reset = () => { setBrand(''); setCc(''); setType(''); setPrice(''); setCat('All Bikes'); setWish(false) }

  return (
    <div className="space-y-4">
      <div className="relative isolate h-48 overflow-hidden rounded-2xl bg-gradient-to-r from-[#0e1218] to-[#1b222c] sm:h-56">
        <img src={slotPhoto('hero-bikes')} alt="" className="absolute inset-y-0 right-0 -z-10 h-full w-[68%] object-cover object-[center_66%]" style={{ WebkitMaskImage: 'linear-gradient(to right, transparent, #000 38%)', maskImage: 'linear-gradient(to right, transparent, #000 38%)' }} />
        <div className="flex h-full flex-col justify-center p-7 text-white sm:p-9">
          <div className="mb-2 text-[11px] font-semibold tracking-[.3em] text-white/85">BIKES</div>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Find Your<br />Next Bike</h1>
          <p className="mt-2 text-sm text-white/90">Compare. Explore. Decide.<br />Your next adventure starts here.</p>
        </div>
      </div>

      <form className="rounded-xl border border-white/10 bg-night-2 p-4" onSubmit={(e) => { e.preventDefault(); resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto_auto]">
          <DarkSel label="Brand" value={brand} onChange={setBrand} ph="All Brands" opts={brands.map((b) => ({ v: b, l: b }))} />
          <DarkSel label="Engine Capacity (CC)" value={cc} onChange={setCc} ph="Any CC" opts={CC.map((c) => ({ v: c.id, l: c.l }))} />
          <DarkSel label="Type of Bike" value={type} onChange={setType} ph="All Types" opts={types.map((t) => ({ v: t, l: t }))} />
          <DarkSel label="Price Range" value={price} onChange={setPrice} ph="Any Price" opts={PRICE.map((c) => ({ v: c.id, l: c.l }))} />
          <button className="btn btn-primary self-end !h-[42px]"><Search size={15} /> Search Bikes</button>
          <button type="button" className="btn self-end !h-[42px] border border-white/15 bg-transparent text-white hover:bg-white/10" onClick={reset}><RotateCcw size={14} /> Reset Filters</button>
        </div>
      </form>

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Bike categories">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={cat === t} onClick={() => setCat(t)} className={`flex h-[58px] min-w-[84px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors ${cat === t ? 'border-accent bg-accent/15 text-white' : 'border-white/10 bg-night-2 text-white/75 hover:bg-white/5'}`}>
            <BikeIcon size={19} className={cat === t ? 'text-accent-2' : ''} /> {t}
          </button>
        ))}
      </div>

      <div ref={resultsRef} className="scroll-mt-20 rounded-2xl bg-bg p-4 sm:p-5">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold">{wish ? 'Wishlist' : cat} <span className="text-sm font-medium text-mute">· {list.length}</span></h2>
              <div className="flex items-center gap-2">
                <button className="chip" aria-pressed={wish} onClick={() => setWish(!wish)}><Heart size={12} /> Wishlist ({s.favBikes.length})</button>
                <label className="flex items-center gap-2 text-xs text-mute">Sort by:
                  <select className="input !h-9 !w-auto !py-1 !text-xs" value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="popularity">Popularity</option><option value="price">Price: low to high</option><option value="power">Power</option><option value="cc">Engine size</option>
                  </select>
                </label>
              </div>
            </div>
            {list.length === 0 ? (
              <Empty title={wish ? 'Your wishlist is empty' : cat === 'Electric' || cat === 'Off-road' ? `No ${cat.toLowerCase()} bikes in the catalog yet` : 'No motorcycles match'} hint={wish ? 'Tap the heart on any motorcycle to save it here.' : 'Try loosening a filter.'} />
            ) : (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{list.map((b) => <BikeCard key={b.id} bike={b} selected={sel?.id === b.id} onSelect={(id) => { setSelId(id); setDtab('Overview') }} />)}</div>
            )}
          </div>

          {sel && (
            <aside className="card hidden self-start overflow-hidden xl:sticky xl:top-20 xl:block" aria-label="Selected motorcycle">
              <div className="relative">
                <BikeArt hue={sel.hue} bikeId={sel.id} className="h-48" />
                <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">{idx + 1}/{list.length}</span>
                <button aria-label="Previous bike" onClick={() => step(-1)} className="absolute left-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white"><ChevronLeft size={16} /></button>
                <button aria-label="Next bike" onClick={() => step(1)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white"><ChevronRight size={16} /></button>
              </div>
              <div className="flex items-center justify-between gap-2 bg-night px-4 py-3 text-white">
                <div className="min-w-0"><div className="truncate text-sm font-bold">{sel.brand} {sel.model}</div><div className="text-sm font-extrabold">{sel.priceLakh ? `₹ ${sel.priceLakh.toFixed(2)} Lakh` : 'Price n/a'} <span className="text-[10px] font-normal text-white/60">(Ex-showroom)</span></div></div>
                <Link to={`/bikes/${sel.id}`} className="btn !rounded-lg border border-white/20 !px-3 !py-1.5 text-xs text-white hover:bg-white/10">View Details</Link>
              </div>
              <Tabs flush value={dtab} onChange={setDtab} tabs={(['Overview', 'Specs', 'Pros & Cons', 'Images', 'Reviews'] as const).map((t) => ({ id: t, label: t }))} />
              <div className="space-y-3 p-4 text-[13px]">
                {dtab === 'Overview' && (<><p className="leading-relaxed text-mute">{sel.overview}</p><ProsCons b={sel} /></>)}
                {dtab === 'Specs' && (
                  <dl className="divide-y divide-line">
                    {[['Engine', sel.cc ? `${sel.cc} cc` : 'Electric motor'], ['Power', sel.bhp ? `${sel.bhp} bhp` : '—'], ['Torque', sel.nm ? `${sel.nm} Nm` : '—'], ['Transmission', sel.transmission], ['Kerb weight', sel.weightKg ? `${sel.weightKg} kg` : '—'], ['Fuel tank', sel.fuelL ? `${sel.fuelL} L` : '—'], ['Mileage (claimed)', sel.mileage ? `${sel.mileage} kmpl` : 'Not available']].map(([k, v]) => <div key={k} className="flex justify-between py-1.5"><dt className="text-mute">{k}</dt><dd className="font-medium">{v}</dd></div>)}
                  </dl>
                )}
                {dtab === 'Pros & Cons' && <ProsCons b={sel} />}
                {dtab === 'Images' && <p className="py-4 text-center text-mute">Photo galleries arrive with media storage in the full build.</p>}
                {dtab === 'Reviews' && <p className="py-4 text-center text-mute">Owner reviews are planned. Meet owners in the {sel.brand} community instead.</p>}
                <button className={`btn w-full ${s.favBikes.includes(sel.id) ? 'btn-ghost' : 'btn-primary'}`} onClick={() => s.toggleFavBike(sel.id)}><Heart size={15} fill={s.favBikes.includes(sel.id) ? 'currentColor' : 'none'} /> {s.favBikes.includes(sel.id) ? 'In Wishlist' : 'Add to Wishlist'}</button>
              </div>
            </aside>
          )}
        </div>

        <section className="mt-6">
          <h3 className="mb-3 text-base font-extrabold">Popular Brands</h3>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
            {['Royal Enfield', 'Yamaha', 'Honda', 'KTM', 'Bajaj', 'Triumph', 'BMW', 'Suzuki', 'Hero'].map((b) => (
              <button key={b} onClick={() => { setBrand(brand === b ? '' : b); resultsRef.current?.scrollIntoView({ behavior: 'smooth' }) }} aria-pressed={brand === b} className={`card flex h-16 w-28 shrink-0 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${brand === b ? '!border-accent' : ''}`}>
                <BrandBadge name={b} size={26} square /> {b}
              </button>
            ))}
          </div>
        </section>
      </div>
      <p className="flex items-start gap-2 text-xs text-white/50"><Info size={14} className="mt-0.5 shrink-0" /> Specifications and prices are approximate sample data and show “—” when unavailable. Production data will carry its source and model-year/variant.</p>
      <CompareTray />
    </div>
  )
}

function DarkSel({ label, value, onChange, ph, opts }: { label: string; value: string; onChange: (v: string) => void; ph: string; opts: { v: string; l: string }[] }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold text-white/80">{label}</span>
      <select className="input !border-white/10 !bg-night !text-white" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">{ph}</option>
        {opts.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
    </label>
  )
}

function ProsCons({ b }: { b: Bike }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-lg bg-[#e6f5ee] p-3"><div className="mb-1 flex items-center gap-1.5 font-bold text-[#1c7a52]"><Check size={14} /> Pros</div><ul className="space-y-1 text-[12px] text-ink/80">{b.pros.map((p) => <li key={p}>• {p}</li>)}</ul></div>
      <div className="rounded-lg bg-[#fbe9e9] p-3"><div className="mb-1 flex items-center gap-1.5 font-bold text-bad"><X size={14} /> Cons</div><ul className="space-y-1 text-[12px] text-ink/80">{b.cons.map((p) => <li key={p}>• {p}</li>)}</ul></div>
    </div>
  )
}

export function CompareTray() {
  const s = useStore()
  if (!s.compare.length) return null
  return (
    <div className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-xl lg:bottom-5 lg:left-[calc(50%+7rem)]">
      <div className="card flex items-center gap-3 border-accent/40 p-3 shadow-2xl">
        <GitCompareArrows size={18} className="text-accent" />
        <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          {s.compare.map((id) => (
            <span key={id} className="tag shrink-0 bg-surface text-ink">{bikeById(id)?.model}<button aria-label={`Remove ${bikeById(id)?.model}`} onClick={() => s.toggleCompare(id)}><X size={11} /></button></span>
          ))}
        </div>
        <Link to="/bikes/compare" className={`btn btn-primary !py-1.5 ${s.compare.length < 2 ? 'pointer-events-none opacity-50' : ''}`} aria-disabled={s.compare.length < 2}>Compare ({s.compare.length})</Link>
      </div>
    </div>
  )
}

export function BikeDetail() {
  const { id } = useParams()
  const b = bikeById(id ?? '')
  const s = useStore()
  const communities = useCommunity((c) => c.communities)
  const loadCommunities = useCommunity((c) => c.loadCommunities)
  useEffect(() => { void loadCommunities() }, [loadCommunities])
  if (!b) return <Empty title="Motorcycle not found" action={<Link className="btn btn-primary" to="/bikes">Back to Bikes</Link>} />
  const comm = b.communityId ? communities.find((c) => c.slug === b.communityId) : undefined
  const similar = bikes.filter((x) => x.id !== b.id && (x.category === b.category || Math.abs(x.cc - b.cc) < 80)).slice(0, 3)
  const fav = s.favBikes.includes(b.id)
  const cmp = s.compare.includes(b.id)
  const rows: [string, string][] = [
    ['Engine', b.cc ? `${b.cc} cc` : 'Electric motor'], ['Power', b.bhp ? `${b.bhp} bhp` : '—'], ['Torque', b.nm ? `${b.nm} Nm` : '—'], ['Transmission', b.transmission],
    ['Claimed mileage', b.mileage ? `${b.mileage} kmpl` : 'Not available'], ['Kerb weight', b.weightKg ? `${b.weightKg} kg` : '—'], ['Fuel capacity', b.fuelL ? `${b.fuelL} L` : '—'],
    ['Brakes', b.brakes], ['Suspension', b.suspension],
  ]
  return (
    <div>
      <Link to="/bikes" className="mb-3 inline-block text-sm text-mute hover:text-ink">← Back to Bikes</Link>
      <div className="card mb-5 overflow-hidden">
        <Hero hue={b.hue} photo={bikePhoto(b.id)} className="grid h-60 place-items-end sm:h-80">
          <div className="relative p-5 text-center">
            <div className="font-display text-sm font-semibold uppercase tracking-[.3em] text-white/70">{b.brand} · {b.year}</div>
            <h1 className="font-display text-5xl font-extrabold text-white sm:text-6xl">{b.model}</h1>
          </div>
        </Hero>
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <span className="tag bg-surface-2 text-mute">{b.category}</span>
            <div className="mt-2 font-display text-3xl font-extrabold">{b.priceLakh ? `₹${b.priceLakh} lakh` : 'Price not available'}{b.priceLakh && <span className="ml-2 text-sm font-normal text-mute">approx. ex-showroom</span>}</div>
          </div>
          <div className="flex gap-2">
            <button className={`btn ${cmp ? 'btn-primary' : 'btn-ghost'}`} onClick={() => s.toggleCompare(b.id)}><GitCompareArrows size={15} /> {cmp ? 'In comparison' : 'Compare'}</button>
            <button className={`btn btn-ghost ${fav ? '!text-bad' : ''}`} onClick={() => s.toggleFavBike(b.id)} aria-pressed={fav}><Heart size={15} fill={fav ? 'currentColor' : 'none'} /> {fav ? 'Saved' : 'Save'}</button>
          </div>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <section className="card overflow-hidden">
            <h2 className="px-5 pb-2 pt-4 font-display text-2xl font-bold">Specifications</h2>
            <dl className="divide-y divide-line">{rows.map(([k, v]) => <div key={k} className="grid grid-cols-2 gap-3 px-5 py-2.5 text-sm"><dt className="text-mute">{k}</dt><dd className={v === '—' || v === 'Not available' ? 'text-mute' : 'font-medium'}>{v}</dd></div>)}</dl>
            <p className="border-t border-line px-5 py-2.5 text-[11px] text-mute">Source: {b.source}</p>
          </section>
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="card p-5"><h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold"><ThumbsUp size={16} className="text-good" /> Pros</h2><ul className="space-y-1.5 text-sm text-mute">{b.pros.map((p) => <li key={p}>• {p}</li>)}</ul></section>
            <section className="card p-5"><h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold"><ThumbsDown size={16} className="text-bad" /> Cons</h2><ul className="space-y-1.5 text-sm text-mute">{b.cons.map((p) => <li key={p}>• {p}</li>)}</ul></section>
          </div>
          <section className="card p-5">
            <h2 className="mb-3 font-display text-2xl font-bold">Owner reviews</h2>
            <p className="text-sm text-mute">Owner review submission is planned. For now, join the conversation with other owners.</p>
          </section>
        </div>
        <div className="space-y-5">
          {comm && (
            <Link to={`/community/${comm.slug}`} className="card block overflow-hidden transition-colors hover:border-accent/50">
              <Hero hue={comm.hue} className="h-16" />
              <div className="p-4"><div className="mb-1 flex items-center gap-1.5 text-xs text-mute"><Users size={12} /> Related community</div><div className="font-display text-xl font-bold">{comm.name}</div></div>
            </Link>
          )}
          <section className="card p-5">
            <h2 className="mb-3 font-display text-xl font-bold">Similar motorcycles</h2>
            <div className="space-y-3">{similar.map((x) => <Link key={x.id} to={`/bikes/${x.id}`} className="flex items-center justify-between text-sm hover:text-accent"><span>{x.brand} {x.model}</span><span className="text-xs text-mute">{x.priceLakh ? `₹${x.priceLakh}L` : '—'}</span></Link>)}</div>
          </section>
        </div>
      </div>
      <CompareTray />
    </div>
  )
}

interface Row { label: string; get: (b: Bike) => number | string | null; unit?: string; fmt?: (v: number) => string; better?: 'high' | 'low' }
const compareRows: Row[] = [
  { label: 'Price (approx.)', get: (b) => b.priceLakh, fmt: (v) => `₹${v} lakh`, better: 'low' },
  { label: 'Engine', get: (b) => (b.cc ? b.cc : null), unit: 'cc', better: 'high' },
  { label: 'Power', get: (b) => b.bhp, unit: 'bhp', better: 'high' },
  { label: 'Torque', get: (b) => b.nm, unit: 'Nm', better: 'high' },
  { label: 'Claimed mileage', get: (b) => b.mileage, unit: 'kmpl', better: 'high' },
  { label: 'Kerb weight', get: (b) => b.weightKg, unit: 'kg', better: 'low' },
  { label: 'Fuel capacity', get: (b) => b.fuelL, unit: 'L', better: 'high' },
  { label: 'Category', get: (b) => b.category },
  { label: 'Transmission', get: (b) => b.transmission },
  { label: 'Brakes', get: (b) => b.brakes },
  { label: 'Suspension', get: (b) => b.suspension },
]

export function ComparePage() {
  const s = useStore()
  const [picker, setPicker] = useState('')
  const sel = s.compare.map((id) => bikeById(id)).filter(Boolean) as Bike[]
  if (sel.length === 0)
    return <Empty title="Nothing to compare yet" hint="Add two to four motorcycles from the catalog." action={<Link to="/bikes" className="btn btn-primary">Browse bikes</Link>} />
  return (
    <div>
      <PageHeader title="Compare" sub="Missing data is shown as “—”, never guessed." right={<button className="btn btn-ghost" onClick={s.clearCompare}>Clear all</button>} />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className="w-40 p-3 text-left text-xs font-semibold uppercase tracking-wider text-mute">Model</th>
              {sel.map((b) => (
                <th key={b.id} className="p-3 text-left align-top">
                  <Link to={`/bikes/${b.id}`} className="font-display text-xl font-bold hover:text-accent">{b.model}</Link>
                  <div className="text-xs font-normal text-mute">{b.brand}</div>
                  <button className="mt-1 text-xs font-normal text-mute underline-offset-2 hover:text-bad hover:underline" onClick={() => s.toggleCompare(b.id)}>Remove</button>
                </th>
              ))}
              {sel.length < 4 && (
                <th className="p-3 text-left align-top">
                  <select className="input !py-1.5 text-xs" value={picker} aria-label="Add motorcycle" onChange={(e) => { if (e.target.value) s.toggleCompare(e.target.value); setPicker('') }}>
                    <option value="">+ Add motorcycle</option>
                    {bikes.filter((b) => !s.compare.includes(b.id)).map((b) => <option key={b.id} value={b.id}>{b.brand} {b.model}</option>)}
                  </select>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {compareRows.map((r) => {
              const nums = sel.map((b) => r.get(b)).filter((v): v is number => typeof v === 'number')
              const best = r.better && nums.length > 1 ? (r.better === 'high' ? Math.max(...nums) : Math.min(...nums)) : null
              return (
                <tr key={r.label} className="border-b border-line last:border-0">
                  <th className="p-3 text-left text-xs font-semibold text-mute">{r.label}</th>
                  {sel.map((b) => {
                    const v = r.get(b)
                    const isBest = best !== null && v === best
                    return (
                      <td key={b.id} className={`p-3 ${v === null ? 'text-mute' : ''}`}>
                        {v === null ? '—' : <span className={isBest ? 'font-bold text-good' : ''}>{typeof v === 'number' && r.fmt ? r.fmt(v) : v}{r.unit && typeof v === 'number' ? ` ${r.unit}` : ''}</span>}
                      </td>
                    )
                  })}
                  {sel.length < 4 && <td />}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-mute">Highlighted values are best among motorcycles that report that field. Variants/model years can differ; production data will be versioned.</p>
    </div>
  )
}
