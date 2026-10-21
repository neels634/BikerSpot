import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { ArrowRight, ChevronRight, Clock, Compass, ImageIcon, MapPin, Mountain, Route as RouteIcon, Users } from 'lucide-react'
import { Composer } from '../components/Composer'
import { feedTabs } from '../community/feed'
import { useFeed } from '../community/hooks'
import { EmptyFeed, FeedList } from '../community/ui'
import type { FeedTab } from '../community/types'
import { Scene } from '../components/Scene'
import { Hero, Tabs, fmtHours } from '../components/ui'
import { destById } from '../data/destinations'
import { destPhoto } from '../data/photos'
import type { LibraryRoute } from '../planner/library'
import { TOUR_CITIES, daySeed, pickTours } from '../planner/tours'

const tiles = [
  { to: '/explore', title: 'Find Routes', sub: 'Plan your next ride', icon: MapPin },
  { to: '/community', title: 'Join Community', sub: 'Meet riders like you', icon: Users },
  { to: '/explore?tab=saved', title: 'Discover Places', sub: 'Your saved routes', icon: Mountain },
  { to: '/poster', title: 'Poster Studio', sub: 'Share your ride as a poster', icon: ImageIcon },
]

export default function HomePage() {
  const nav = useNavigate()
  const { openCompose } = useOutletContext<{ openCompose: () => void }>()
  const [tab, setTab] = useState<FeedTab>('all')
  const [city, setCity] = useState('')
  const tours = useTours(city)

  const feed = useFeed({ tab })

  return (
    <div className="space-y-5">
      <Scene slot="hero-home" tone="sunset" milestone className="h-64 rounded-2xl sm:h-72">
        <div className="flex h-full flex-col justify-center p-7 text-white sm:p-10">
          <div className="mb-3 text-[11px] font-semibold tracking-[.3em] text-white/85">EXPLORE · RIDE · BELONG</div>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Same Roads.<br />Different Stories.</h1>
          <p className="mt-3 max-w-md text-sm text-white/90">A community of riders, routes and real experiences.</p>
          <div className="mt-5"><button className="btn btn-primary !px-6" onClick={() => nav('/explore')}>Explore Now <ArrowRight size={16} /></button></div>
        </div>
      </Scene>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tiles.map(({ to, title, sub, icon: Icon }) => (
          <Link key={title} to={to} className="card flex items-center gap-3 p-4 transition-shadow hover:shadow-md">
            <Icon size={26} className="shrink-0 text-ink" strokeWidth={1.8} />
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{title}</span><span className="block truncate text-xs text-mute">{sub}</span></span>
            <ChevronRight size={16} className="text-ink/70" />
          </Link>
        ))}
      </div>

      <section aria-labelledby="tours">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h2 id="tours" className="text-xl font-extrabold">Tours for you</h2>
          <Link to={`/explore/routes${city ? `?city=${city}` : ''}`} className="flex items-center gap-1 text-sm font-semibold text-accent hover:underline">Explore all 1,000 routes <ArrowRight size={14} /></Link>
        </div>
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Start city">
          <button className="chip" aria-pressed={!city} onClick={() => setCity('')}>All cities</button>
          {TOUR_CITIES.map((c) => <button key={c} className="chip" aria-pressed={city === c} onClick={() => setCity(c)}>From {destById(c)?.name}</button>)}
        </div>
        <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
          {tours
            ? tours.map((r) => <TourCard key={r.id} route={r} />)
            : Array.from({ length: 4 }, (_, i) => <div key={i} className="card h-[232px] w-72 shrink-0 animate-pulse bg-surface-2" aria-hidden />)}
        </div>
      </section>

      <section aria-labelledby="feed">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b border-line">
          <h2 id="feed" className="text-xl font-extrabold">Community Feed</h2>
          <div className="-mb-px"><Tabs<FeedTab> flush value={tab} onChange={setTab} tabs={feedTabs.map((t) => ({ id: t.id, label: t.label }))} /></div>
        </div>
        <div className="mb-3"><Composer /></div>
        <FeedList
          feed={feed}
          empty={<EmptyFeed title="Be the first to start a conversation" hint="Share your rides, ask questions, review bikes or post upcoming events." action={<button className="btn btn-primary mt-3 !px-7" onClick={openCompose}>Create a Post</button>} />}
        />
      </section>
      <p className="flex items-center gap-1.5 pb-2 text-[11px] text-mute"><Compass size={12} /> Community posts are real and shared with every rider. Route distances and bike specs are illustrative sample data.</p>
    </div>
  )
}

/** Loads the route library on demand (it is ~500 KB) and picks today's tours for the chosen start city. */
function useTours(city: string) {
  const [lib, setLib] = useState<LibraryRoute[] | null>(null)
  useEffect(() => {
    let live = true
    void import('../planner/library').then((m) => live && setLib(m.libraryRoutes()))
    return () => { live = false }
  }, [])
  return useMemo(() => (lib ? pickTours(lib, { count: 9, seed: daySeed(), city: city || undefined, hasPhoto: (d) => !!destPhoto(d) }) : null), [lib, city])
}

function TourCard({ route: r }: { route: LibraryRoute }) {
  const destId = r.stops[r.stops.length - 1]
  const dest = destById(destId)
  const via = r.stops.length - 1
  return (
    <Link to={`/explore/routes/r/${r.id}`} className="card group flex w-72 shrink-0 snap-start flex-col overflow-hidden transition-colors hover:border-accent/50">
      <Hero hue={dest?.hue ?? 20} photo={destPhoto(destId)} className="h-36">
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="tag bg-black/40 text-white backdrop-blur">From {destById(r.city)?.name}</span>
          <span className="tag bg-black/40 text-white backdrop-blur">{r.difficulty}</span>
        </div>
        <div className="absolute bottom-3 left-3 right-3 text-white">
          <div className="font-display text-2xl font-bold leading-tight">{dest?.name ?? destId}</div>
        </div>
      </Hero>
      <div className="flex flex-1 flex-col p-3.5">
        <div className="line-clamp-1 text-xs text-mute">{r.theme}{via > 0 ? ` · via ${via} stop${via > 1 ? 's' : ''}` : ''}</div>
        <div className="mt-2 flex items-center gap-3 whitespace-nowrap text-sm">
          <span className="flex items-center gap-1.5"><RouteIcon size={14} className="text-accent" /> {Math.round(r.km)} km</span>
          <span className="flex items-center gap-1.5 text-mute"><Clock size={14} /> ~{r.minutes < 60 ? `${Math.round(r.minutes)} min` : fmtHours(r.minutes / 60)}</span>
          <span className="ml-auto font-mono text-[11px] text-mute">{r.id}</span>
        </div>
      </div>
    </Link>
  )
}
