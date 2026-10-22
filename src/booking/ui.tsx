import { useEffect, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { BadgeCheck, CalendarDays, Clock, FlaskConical, Heart, Loader2, MapPin, Mountain, RefreshCw, Route as RouteIcon, Users } from 'lucide-react'
import { Hero } from '../components/ui'
import { PAYMENT_NOTE } from './data.ts'
import { daysUntil, nextDeparture, seatsLeft } from './service.ts'
import { useBookingStore } from './store.ts'
import type { Departure, Organizer, Ride } from './types.ts'

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
export const fmtDay = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const fmtShort = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const durationLabel = (r: Ride) => (r.days === 1 ? '1 day' : `${r.days} days · ${r.days - 1} night${r.days - 1 === 1 ? '' : 's'}`)
export const hueFor = (r: Ride) => (r.categories[0] === 'coastal' ? 195 : r.categories[0] === 'mountain' ? 215 : r.categories[0] === 'night' ? 250 : r.categories[0] === 'offroad' ? 95 : 28)

export function useOrganizer(id: string): Organizer | undefined {
  return useBookingStore((s) => s.organizers.find((o) => o.id === id))
}

/** Next open departure and its seat count (counted by the backend from confirmed bookings). */
export function useRideStatus(ride: Ride) {
  const next = nextDeparture(ride, Date.now())
  const left = next ? seatsLeft(next) : 0
  return { next, left, soldOut: !next || left === 0 }
}
export const useDepartureLeft = (dep: Departure | undefined) => (dep ? seatsLeft(dep) : 0)

/** Mock-payment notice: tours and bookings are real, money is not. */
export function PaymentBanner() {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink/70">
      <FlaskConical size={14} className="mt-0.5 shrink-0 text-accent-2" /> {PAYMENT_NOTE}
    </div>
  )
}

/** Shown while tours load, or when loading failed. Renders children once data is ready. */
export function Loading({ children }: { children: ReactNode }) {
  const status = useBookingStore((s) => s.status)
  const load = useBookingStore((s) => s.load)
  if (status === 'ready') return <>{children}</>
  if (status === 'error') {
    return (
      <div className="card grid place-items-center gap-2 px-6 py-14 text-center">
        <div className="font-bold">Couldn’t load rides</div>
        <p className="text-sm text-mute">Check your connection and try again.</p>
        <button className="btn btn-ghost" onClick={() => void load(true)}><RefreshCw size={14} /> Try again</button>
      </div>
    )
  }
  return <div className="card grid place-items-center px-6 py-14" role="status" aria-label="Loading rides"><Loader2 size={26} className="animate-spin text-accent" /></div>
}

export function BookNav() {
  // Every Book Rides page renders this, so it is where the tour data gets loaded.
  const load = useBookingStore((s) => s.load)
  useEffect(() => { void load() }, [load])
  const tabs = [
    { to: '/book-rides', label: 'Discover', end: true },
    { to: '/book-rides/bookings', label: 'My Bookings' },
    { to: '/book-rides/organizer', label: 'Organizer' },
  ]
  return (
    <nav aria-label="Book Rides sections" className="flex gap-1.5">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${isActive ? 'bg-accent text-white' : 'bg-surface text-ink/75 hover:bg-line'}`}>
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Book Rides page: section tabs, header and content panel (theme tokens, so it follows light/dark mode). */
export function BookPage({ title, sub, back, right, children }: { title: string; sub?: string; back?: { to: string; label: string }; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <BookNav />
      <div className="flex flex-wrap items-end justify-between gap-3 text-ink">
        <div>
          {back && <Link to={back.to} className="mb-1 inline-block text-xs text-mute hover:text-ink">← {back.label}</Link>}
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{title}</h1>
          {sub && <p className="mt-1 text-sm text-ink/70">{sub}</p>}
        </div>
        {right}
      </div>
      <div className="rounded-2xl bg-bg p-4 sm:p-5">{children}</div>
    </div>
  )
}

/** Shown only for organizers a BikerSpot admin has checked. */
export function VerifiedBadge({ org, small }: { org?: Organizer; small?: boolean }) {
  if (!org?.verifiedAt) return null
  return (
    <span className={`tag shrink-0 bg-good-soft text-good-ink ${small ? '!px-1.5 !py-0 !text-[10px]' : ''}`} title="BikerSpot has checked this organizer’s name and contact details">
      <BadgeCheck size={small ? 11 : 12} /> Verified{small ? '' : ' organizer'}
    </span>
  )
}

export function RideCard({ ride, compact }: { ride: Ride; compact?: boolean }) {
  const nav = useNavigate()
  const wished = useBookingStore((s) => s.wishlist.includes(ride.id))
  const toggle = useBookingStore((s) => s.toggleWish)
  const org = useOrganizer(ride.organizerId)
  const { next, left, soldOut } = useRideStatus(ride)
  const diffTone = ride.difficulty === 'Easy' ? 'bg-good-soft text-good-ink' : ride.difficulty === 'Moderate' ? 'bg-warn-soft text-warn-ink' : 'bg-bad-soft text-bad'
  const urgent = !soldOut && left <= 4
  return (
    <article className="card group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <div className="relative">
        <Link to={`/book-rides/${ride.id}`} aria-label={`View details for ${ride.title}`}>
          <Hero hue={hueFor(ride)} photo={ride.images[0]} className={compact ? 'h-36' : 'h-44'}>
            <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur"><MapPin size={12} /> {ride.destination}</span>
          </Hero>
        </Link>
        <div className="absolute left-3 top-3 flex gap-1.5">
          <span className={`tag ${diffTone}`}><Mountain size={10} /> {ride.difficulty}</span>
        </div>
        <button
          onClick={() => toggle(ride.id)} aria-pressed={wished} aria-label={wished ? 'Remove from saved rides' : 'Save ride'}
          className={`absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-surface/90 shadow ${wished ? 'text-bad' : 'text-ink/70'}`}
        >
          <Heart size={15} fill={wished ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <Link to={`/book-rides/${ride.id}`} className="text-[17px] font-extrabold leading-snug hover:text-accent">{ride.title}</Link>
        <div className="mt-1 text-xs text-mute">{ride.from} → {ride.destination}</div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-mute">
          <span className="flex items-center gap-1.5"><RouteIcon size={14} className="text-accent" /> {ride.km.toLocaleString('en-IN')} km</span>
          <span className="flex items-center gap-1.5"><Clock size={14} /> {durationLabel(ride)}</span>
          <span className="flex items-center gap-1.5"><CalendarDays size={14} /> {next ? fmtShort(next.date) : 'No dates'}</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-mute">
          <span className="flex min-w-0 items-center gap-1.5"><span className="truncate">by <strong className="text-ink">{org?.name ?? 'Organizer'}</strong></span><VerifiedBadge org={org} small /></span>
          <span className="shrink-0">No reviews yet</span>
        </div>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            <div className="text-[11px] text-mute">from</div>
            <div className="text-xl font-extrabold leading-none">{inr(ride.basePrice)}<span className="text-xs font-medium text-mute"> / rider</span></div>
            <div className={`mt-1 flex items-center gap-1 text-[11px] font-semibold ${soldOut ? 'text-bad' : urgent ? 'text-warn-strong' : 'text-mute'}`}><Users size={12} /> {soldOut ? 'Sold out' : `${left} seat${left === 1 ? '' : 's'} left`}</div>
          </div>
          <div className="flex gap-2">
            <Link to={`/book-rides/${ride.id}`} className="btn btn-ghost !px-3.5 !py-2">View Details</Link>
            <button className="btn btn-primary !px-3.5 !py-2" disabled={soldOut} onClick={() => nav(`/book-rides/${ride.id}/book?departure=${next?.id}`)}>{soldOut ? 'Sold out' : 'Book Now'}</button>
          </div>
        </div>
      </div>
    </article>
  )
}

/** Schematic ordered list of stops. Deliberately not a map: organizer-entered stops have no coordinates. */
export function StopChain({ stops }: { stops: { name: string }[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-y-2 text-sm">
      {stops.map((s, i) => (
        <li key={s.name + i} className="flex items-center">
          <span className={`rounded-full border px-3 py-1 font-medium ${i === 0 || i === stops.length - 1 ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-surface text-mute'}`}>{s.name}</span>
          {i < stops.length - 1 && <span className="mx-1.5 h-px w-5 bg-line" aria-hidden />}
        </li>
      ))}
    </ol>
  )
}

export const daysAway = (d: string) => {
  const n = daysUntil(d, Date.now())
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : `${-n} days ago`
}
