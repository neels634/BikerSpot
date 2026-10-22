// The signed-in rider's home. Its one question: where do I ride this weekend, and what's happening with my riders?
// Layout from the design-taste-frontend app rules ("Accent ladder", seed 854205484): milestone yellow only on small
// marks, its pale tint on the selected control, a near-black primary action, everything from real data.
import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { BookOpen, CalendarDays, ChevronRight, Image as ImageIcon, Plus, Route as RouteIcon, Stamp, Ticket } from 'lucide-react'
import { Composer } from '../components/Composer'
import { LogRide } from './Explore'
import { feedTabs } from '../community/feed'
import { useFeed } from '../community/hooks'
import { useCommunity } from '../community/store'
import { CommunityBadge, EmptyFeed, FeedList } from '../community/ui'
import type { FeedTab } from '../community/types'
import { Tabs, fmtDate } from '../components/ui'
import { destById } from '../data/destinations'
import { daysUntil } from '../booking/service'
import { useBookingStore } from '../booking/store'
import type { LibraryRoute } from '../planner/library'
import { TOUR_CITIES, daySeed, pickTours, type TourCity } from '../planner/tours'
import { deriveStamps, deriveStats, useStore } from '../store'

const cityName = (c: string) => destById(c)?.name ?? c
/** "Harishchandragad base (Pachnai region)" → "Harishchandragad": the name a rider would say. */
const placeName = (id: string) => (destById(id)?.name ?? id).replace(/\s*\(.*\)\s*/g, '').replace(/\s+(base|region|countryside|area|corridor)$/i, '')
const fmtMin = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`)

function weekendLabel(now = new Date()) {
  const d = now.getDay()
  if (d === 6 || d === 0) return 'this weekend'
  const sat = new Date(now)
  sat.setDate(now.getDate() + (6 - d))
  return `Sat ${sat.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
}

/** The rider's home city from their profile, when it is one of the three cities routes start from. */
function useHomeCity(): TourCity {
  const loc = useStore((s) => s.profile.location.toLowerCase())
  return (TOUR_CITIES.find((c) => loc.includes(c)) ?? 'pune') as TourCity
}

/** Loads the route library on demand (it is ~500 KB) and picks today's routes from the city, nearest first. */
function useWeekendRoutes(city: TourCity) {
  const [lib, setLib] = useState<LibraryRoute[] | null>(null)
  useEffect(() => {
    let live = true
    void import('../planner/library').then((m) => live && setLib(m.libraryRoutes()))
    return () => { live = false }
  }, [])
  return useMemo(() => (lib ? pickTours(lib, { count: 5, seed: daySeed(), city }).sort((a, b) => a.km - b.km) : null), [lib, city])
}

/** The rider's next confirmed group ride, from Book Rides. */
function useNextBooking() {
  const bookings = useBookingStore((s) => s.bookings)
  const tours = useBookingStore((s) => s.rides)
  const userId = useStore((s) => s.userId)
  return useMemo(() => {
    const now = Date.now()
    return bookings
      .filter((b) => b.userId === userId && b.status === 'confirmed')
      .map((b) => {
        const tour = tours.find((t) => t.id === b.rideId)
        const dep = tour?.departures.find((d) => d.id === b.departureId)
        return tour && dep ? { booking: b, tour, date: dep.date, days: daysUntil(dep.date, now) } : null
      })
      .filter((x): x is NonNullable<typeof x> => !!x && x.days >= 0)
      .sort((a, b) => a.date.localeCompare(b.date))[0]
  }, [bookings, tours, userId])
}

export default function HomePage() {
  const { openCompose } = useOutletContext<{ openCompose: () => void }>()
  const [city, setCity] = useState<TourCity>(useHomeCity())
  const routes = useWeekendRoutes(city)
  const next = useNextBooking()
  const [log, setLog] = useState(false)
  const nearest = routes?.[0]

  return (
    <div className="mx-auto max-w-[1180px] space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-2 pt-1">
        <div className="min-w-0">
          <h1 className="font-poster text-[26px] font-extrabold uppercase leading-none tracking-[-0.02em] sm:text-[28px]">Ride {weekendLabel()}</h1>
          <p className="mt-2 max-w-[62ch] text-[15px] text-mute">
            {next && <><Link to={`/book-rides/bookings/${next.booking.ref}`} className="font-semibold text-ink hover:underline">{next.tour.title}</Link> starts {next.days === 0 ? 'today' : next.days === 1 ? 'tomorrow' : `in ${next.days} days`}. </>}
            {nearest ? <>Nearest pick from {cityName(city)}: <span className="text-ink">{placeName(nearest.stops[nearest.stops.length - 1])}</span>, {Math.round(nearest.km)} km.</> : 'Picking today’s routes…'}
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-ghost" onClick={() => setLog(true)}><Plus size={15} /> Log a ride</button>
          <Link to="/explore" className="btn btn-dark"><RouteIcon size={15} /> Plan a ride</Link>
        </div>
      </header>

      {/* Row 1: the milestone board (the screen's answer) beside the rider's own numbers and next booked ride. */}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <MilestoneBoard city={city} setCity={setCity} routes={routes} />
        <div className="grid gap-4">
          <RidingNumbers />
          <NextRide next={next} />
        </div>
      </div>

      {/* Row 2: the community feed beside the rider's crews and shortcuts. */}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <CommunityFeed openCompose={openCompose} />
        <div className="grid gap-4 lg:sticky lg:top-24">
          <Crews />
          <Shortcuts />
        </div>
      </div>
      {log && <LogRide onClose={() => setLog(false)} />}
    </div>
  )
}

/* ---------------- the milestone board ---------------- */

/** A tiny highway milestone: white stone, painted cap. The one place the full yellow appears. */
const StoneMark = () => (
  <span aria-hidden className="relative block h-[26px] w-[18px] shrink-0 overflow-hidden rounded-t-full border border-line bg-surface">
    <span className="absolute inset-x-0 top-0 h-[38%] bg-stone" />
  </span>
)

const DIFF: Record<string, string> = { Easy: 'bg-good-soft text-good-ink', Moderate: 'bg-warn-soft text-warn-ink', 'Moderate–Advanced': 'bg-bad-soft text-bad-ink' }

function MilestoneBoard({ city, setCity, routes }: { city: TourCity; setCity: (c: TourCity) => void; routes: LibraryRoute[] | null }) {
  return (
    <section className="card min-w-0 overflow-hidden lg:col-span-2" aria-labelledby="board-h">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-4">
        <h2 id="board-h" className="text-base font-bold">Today’s picks from {cityName(city)}</h2>
        <div className="flex rounded-lg bg-surface-2 p-0.5" role="radiogroup" aria-label="Start city">
          {TOUR_CITIES.map((c) => (
            <button key={c} role="radio" aria-checked={city === c} onClick={() => setCity(c)}
              className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${city === c ? 'bg-stone-soft text-stone-ink' : 'text-mute hover:text-ink'}`}>
              {cityName(c)}
            </button>
          ))}
        </div>
      </div>
      <ol className="divide-y divide-line border-t border-line">
        {routes
          ? routes.map((r) => {
              const dest = r.stops[r.stops.length - 1]
              const via = r.stops.length - 1
              return (
                <li key={r.id}>
                  <Link to={`/explore/routes/r/${r.id}`} className="group grid grid-cols-[18px_1fr_auto] items-center gap-x-4 px-5 py-3 transition-colors hover:bg-surface-2">
                    <StoneMark />
                    <span className="min-w-0">
                      <span className="line-clamp-2 font-poster text-[16px] font-extrabold uppercase leading-tight tracking-[-0.02em] sm:line-clamp-1 sm:text-[19px]">{placeName(dest)}</span>
                      <span className="mt-0.5 block truncate text-[13px] text-mute"><span className="sm:hidden">{r.difficulty} · </span>{r.theme}{via > 0 ? ` · via ${via} stop${via > 1 ? 's' : ''}` : ' · direct'}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="hidden sm:block"><span className={`tag ${DIFF[r.difficulty] ?? 'bg-surface-2 text-mute'}`}>{r.difficulty}</span></span>
                      <span className="w-[86px] text-right">
                        <span className="block text-[17px] font-semibold tabular-nums">{Math.round(r.km)} <span className="text-[13px] font-normal text-mute">km</span></span>
                        <span className="block text-[13px] tabular-nums text-mute">{fmtMin(r.minutes)}</span>
                      </span>
                      <ChevronRight size={16} className="text-mute transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </li>
              )
            })
          : Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="grid grid-cols-[18px_1fr_auto] items-center gap-x-4 px-5 py-3" aria-hidden>
                <StoneMark />
                <span><span className="block h-[19px] w-40 rounded bg-surface-2" /><span className="mt-1.5 block h-[13px] w-56 rounded bg-surface-2" /></span>
                <span className="block h-[34px] w-[86px] rounded bg-surface-2" />
              </li>
            ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 text-[13px] text-mute">
        <span>Road distance on OpenStreetMap roads · engine time, no traffic</span>
        <Link to={`/explore/routes?city=${city}`} className="font-semibold text-ink hover:underline">All 1,000 routes <ChevronRight size={13} className="inline" /></Link>
      </div>
    </section>
  )
}

/* ---------------- the rider's own numbers ---------------- */

function RidingNumbers() {
  const rides = useStore((s) => s.rides)
  const year = new Date().getFullYear()
  const thisYear = rides.filter((r) => r.date.startsWith(String(year)))
  const st = deriveStats(thisYear)
  const stamps = deriveStamps(rides).length
  const rows: [string, React.ReactNode][] = [
    [`Rides in ${year}`, st.count],
    ['Kilometres', <>{Math.round(st.totalKm).toLocaleString('en-IN')} <span className="text-[13px] font-normal text-mute">km</span></>],
    ['Longest ride', st.longest ? <>{Math.round(st.longest.km)} <span className="text-[13px] font-normal text-mute">km</span></> : <span className="text-mute">—</span>],
    ['Passport stamps', <>{stamps} <span className="text-[13px] font-normal text-mute">all time</span></>],
  ]
  return (
    <section className="card" aria-labelledby="riding-h">
      <div className="flex items-center justify-between px-5 pb-2 pt-4">
        <h2 id="riding-h" className="text-base font-bold">Your riding</h2>
        <Link to="/profile?tab=stats" className="text-[13px] font-semibold text-ink hover:underline">Stats</Link>
      </div>
      <dl className="divide-y divide-line px-5 pb-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between py-2.5">
            <dt className="text-[14px] text-mute">{k}</dt>
            <dd className="text-[20px] font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/* ---------------- next booked group ride ---------------- */

function NextRide({ next }: { next: ReturnType<typeof useNextBooking> }) {
  return (
    <section className="card px-5 py-4" aria-labelledby="next-h">
      <h2 id="next-h" className="text-base font-bold">Next group ride</h2>
      {next ? (
        <Link to={`/book-rides/bookings/${next.booking.ref}`} className="mt-3 block rounded-lg bg-stone-soft px-4 py-3 text-stone-ink transition-colors hover:brightness-[0.98]">
          <span className="block font-semibold">{next.tour.title}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 text-[13px]">
            <span className="flex items-center gap-1"><CalendarDays size={13} /> {fmtDate(next.date)}</span>
            <span>{next.days === 0 ? 'Today' : next.days === 1 ? 'Tomorrow' : `In ${next.days} days`}</span>
            <span>{next.booking.riders.length} rider{next.booking.riders.length === 1 ? '' : 's'} · {next.booking.ref}</span>
          </span>
        </Link>
      ) : (
        <p className="mt-2 text-[14px] text-mute">No group ride booked. <Link to="/book-rides" className="font-semibold text-ink hover:underline">Browse group tours</Link></p>
      )}
    </section>
  )
}

/* ---------------- community ---------------- */

function CommunityFeed({ openCompose }: { openCompose: () => void }) {
  const [tab, setTab] = useState<FeedTab>('all')
  const feed = useFeed({ tab })
  return (
    <section className="min-w-0 space-y-3 lg:col-span-2" aria-labelledby="feed-h">
      <div className="flex flex-wrap items-end justify-between gap-x-4 border-b border-line">
        <h2 id="feed-h" className="pb-2.5 text-base font-bold">From the community</h2>
        <div className="-mb-px min-w-0 max-w-full"><Tabs<FeedTab> flush value={tab} onChange={setTab} tabs={feedTabs.map((t) => ({ id: t.id, label: t.label }))} /></div>
      </div>
      <Composer />
      <FeedList feed={feed} empty={<EmptyFeed title="No posts here yet" hint="Share a ride, ask about a road or post an event for your crew." action={<button className="btn btn-dark mt-3" onClick={openCompose}>Create a post</button>} />} />
    </section>
  )
}

function Crews() {
  const communities = useCommunity((s) => s.communities)
  const memberships = useCommunity((s) => s.memberships)
  const loadCommunities = useCommunity((s) => s.loadCommunities)
  useEffect(() => { void loadCommunities() }, [loadCommunities])
  const mine = communities.filter((c) => memberships[c.id] === 'active')
  return (
    <section className="card" aria-labelledby="crews-h">
      <div className="flex items-center justify-between px-5 pb-2 pt-4">
        <h2 id="crews-h" className="text-base font-bold">Your crews</h2>
        <Link to="/community" className="text-[13px] font-semibold text-ink hover:underline">{mine.length ? 'All' : 'Find a crew'}</Link>
      </div>
      {mine.length === 0 ? (
        <p className="px-5 pb-4 text-[14px] text-mute">You haven’t joined a crew yet. Brand, model and riding-style crews are in Community.</p>
      ) : (
        <ul className="pb-2">
          {mine.slice(0, 4).map((c) => (
            <li key={c.id}>
              <Link to={`/community/${c.slug}`} className="flex items-center gap-3 px-5 py-2 transition-colors hover:bg-surface-2">
                <CommunityBadge c={c} size={30} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{c.name}</span>
                <span className="text-[13px] tabular-nums text-mute">{c.memberCount.toLocaleString('en-IN')} {c.memberCount === 1 ? 'rider' : 'riders'}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const SHORTCUTS = [
  { to: '/explore/passport', label: 'Bike Passport', sub: 'Stamps from places you rode to', icon: Stamp },
  { to: '/explore?tab=saved', label: 'Saved routes', sub: 'Routes you kept for later', icon: BookOpen },
  { to: '/book-rides', label: 'Group tours', sub: 'Dates, seats and refunds up front', icon: Ticket },
  { to: '/poster', label: 'Poster studio', sub: 'Turn a ride into a poster', icon: ImageIcon },
]

function Shortcuts() {
  return (
    <nav className="card py-2" aria-label="Shortcuts">
      {SHORTCUTS.map(({ to, label, sub, icon: Icon }) => (
        <Link key={to} to={to} className="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-surface-2">
          <Icon size={16} strokeWidth={1.6} className="shrink-0 text-mute" />
          <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">{label}</span><span className="block truncate text-[13px] text-mute">{sub}</span></span>
          <ChevronRight size={15} className="text-mute" />
        </Link>
      ))}
    </nav>
  )
}
