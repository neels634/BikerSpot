import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Backpack, Bike, CalendarDays, Check, ChevronDown, Clock, Fuel, Heart, Info, MapPin, Mountain, Route as RouteIcon, ShieldAlert, Star, Sun, Users, X } from 'lucide-react'
import { RouteMap } from '../../components/RouteMap'
import { Avatar, Hero } from '../../components/ui'
import { destById } from '../../data/destinations'
import type { Route } from '../../data/types'
import { daysUntil, experienceLabel, quote } from '../service.ts'
import { useAllRides, useBookingStore } from '../store.ts'
import { BookPage, Loading, RideCard, StopChain, daysAway, durationLabel, fmtDay, fmtShort, hueFor, inr, useDepartureLeft, useOrganizer, VerifiedBadge } from '../ui.tsx'
import type { Departure, Ride } from '../types.ts'

export default function RideDetailPage() {
  const { id } = useParams()
  const rides = useAllRides()
  const ride = rides.find((r) => r.id === id)
  const viewed = useBookingStore((s) => s.viewed)
  const status = useBookingStore((s) => s.status)
  useEffect(() => { if (ride) viewed(ride.id) }, [ride?.id])
  if (status !== 'ready') return <BookPage title="Ride" back={{ to: '/book-rides', label: 'All rides' }}><Loading>{null}</Loading></BookPage>
  if (!ride) {
    return (
      <BookPage title="Ride not found" back={{ to: '/book-rides', label: 'All rides' }}>
        <div className="card p-10 text-center text-sm text-mute">This ride doesn’t exist or has been removed. <Link to="/book-rides" className="font-semibold text-accent hover:underline">Browse rides</Link></div>
      </BookPage>
    )
  }
  return <Detail ride={ride} all={rides} />
}

function Detail({ ride, all }: { ride: Ride; all: Ride[] }) {
  const org = useOrganizer(ride.organizerId)
  const wished = useBookingStore((s) => s.wishlist.includes(ride.id))
  const toggleWish = useBookingStore((s) => s.toggleWish)
  const [img, setImg] = useState(0)
  const [open, setOpen] = useState(0)
  const now = Date.now()
  const upcoming = ride.departures.filter((d) => daysUntil(d.date, now) >= 1).sort((a, b) => a.date.localeCompare(b.date))
  const similar = all.filter((r) => r.id !== ride.id && r.status === 'active' && (r.categories.some((c) => ride.categories.includes(c)) || r.destination === ride.destination)).slice(0, 3)
  const known = ride.stops.filter((s) => s.destId)
  const mapRoute: Route | null = known.length >= 2 && known.every((s) => destById(s.destId!)) ? {
    id: ride.id, name: ride.title, from: known[0].destId!, to: known[known.length - 1].destId!, via: known.slice(1, -1).map((s) => s.destId!), km: ride.km, hours: 0,
    categories: [], difficulty: ride.difficulty, road: 'State road', tags: [], description: '', highlights: [], bestSeason: '', source: 'Schematic',
  } : null
  const diffTone = ride.difficulty === 'Easy' ? 'bg-good-soft text-good-ink' : ride.difficulty === 'Moderate' ? 'bg-warn-soft text-warn-ink' : 'bg-bad-soft text-bad'
  const images = ride.images.length ? ride.images : [undefined]

  return (
    <BookPage title={ride.title} back={{ to: '/book-rides', label: 'All rides' }} sub={`${ride.from} → ${ride.destination}`}
      right={<div className="flex gap-2">{ride.status === 'cancelled' && <span className="tag bg-bad-soft text-bad">Cancelled by organizer</span>}<button onClick={() => toggleWish(ride.id)} aria-pressed={wished} className={`btn !py-1.5 ${wished ? 'btn-primary' : 'btn-ghost'}`}><Heart size={14} fill={wished ? 'currentColor' : 'none'} /> {wished ? 'Saved' : 'Save'}</button></div>}>
      {/* gallery */}
      <div className="grid gap-2 md:grid-cols-[1fr_180px]">
        <Hero hue={hueFor(ride)} photo={images[img]} className="h-64 rounded-xl sm:h-96"><span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white backdrop-blur"><MapPin size={13} /> {ride.destination}</span></Hero>
        <div className="flex gap-2 md:flex-col">
          {images.map((src, i) => (
            <button key={i} onClick={() => setImg(i)} aria-label={`Show photo ${i + 1}`} aria-pressed={img === i} className={`relative h-20 flex-1 overflow-hidden rounded-lg md:h-[7.4rem] md:flex-none ${img === i ? 'ring-2 ring-accent' : 'opacity-80 hover:opacity-100'}`}>
              <Hero hue={hueFor(ride) + i * 20} photo={src} className="!absolute inset-0" />
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* facts */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact icon={<Clock size={15} />} label="Duration" value={durationLabel(ride)} />
            <Fact icon={<RouteIcon size={15} />} label="Total distance" value={`${ride.km.toLocaleString('en-IN')} km`} />
            <Fact icon={<Mountain size={15} />} label="Difficulty" value={<span className={`tag ${diffTone} !text-xs`}>{ride.difficulty}</span>} />
            <Fact icon={<Users size={15} />} label="Group size" value={`Up to ${ride.departures[0]?.seatsTotal ?? '—'} riders`} />
          </div>

          <Card title="Route">
            <StopChain stops={ride.stops} />
            {mapRoute ? (
              <div className="mt-4 h-60 overflow-hidden rounded-xl border border-line"><RouteMap focus={mapRoute} showDestinations={false} /></div>
            ) : (
              <p className="mt-3 text-xs text-mute">A map isn’t shown for this ride: its stops are outside the Maharashtra dataset the prototype map covers.</p>
            )}
            <p className="mt-2 flex items-start gap-1.5 text-[11px] text-mute"><Info size={12} className="mt-0.5 shrink-0" /> Schematic overview of the stops, not to scale and not suitable for navigation. The organizer shares the actual route before departure.</p>
          </Card>

          <Card title="About this ride">
            <p className="text-[15px] leading-relaxed text-ink/90">{ride.description}</p>
            <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Info2 icon={<Star size={15} />} k="Experience required" v={`${experienceLabel(ride.minExperience)} minimum. ${ride.experienceNote}`} />
              <Info2 icon={<Bike size={15} />} k="Recommended motorcycle" v={ride.bikeTypes} />
              <Info2 icon={<RouteIcon size={15} />} k="Road conditions" v={ride.roads} />
              <Info2 icon={<Sun size={15} />} k="Typical season" v={`${ride.season} Live weather isn’t integrated yet — check the forecast before you go.`} />
            </dl>
          </Card>

          <Card title="Itinerary">
            <ol className="space-y-2">
              {ride.itinerary.map((d, i) => (
                <li key={d.day} className="overflow-hidden rounded-xl border border-line bg-surface">
                  <button className="flex w-full items-center gap-3 p-3.5 text-left" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-extrabold text-accent">{d.day}</span>
                    <span className="min-w-0 flex-1"><span className="block text-sm font-bold">Day {d.day}: {d.title}</span><span className="block text-xs text-mute">{d.km ? `${d.km} km` : 'No riding'} · departs {d.departure}</span></span>
                    <ChevronDown size={17} className={`text-mute transition-transform ${open === i ? 'rotate-180' : ''}`} />
                  </button>
                  {open === i && (
                    <div className="grid gap-3 border-t border-line bg-surface-2/60 p-4 text-sm sm:grid-cols-2">
                      <div><div className="text-[11px] font-bold uppercase tracking-wider text-mute">Route</div>{d.from === d.to ? d.from : `${d.from} → ${d.to}`}</div>
                      <div><div className="text-[11px] font-bold uppercase tracking-wider text-mute">Planned stops</div>{d.stops.length ? d.stops.join(' · ') : 'Rest stops as needed'}</div>
                      {d.fuel && <div className="flex gap-1.5"><Fuel size={15} className="mt-0.5 shrink-0 text-accent" /> <span><span className="block text-[11px] font-bold uppercase tracking-wider text-mute">Fuel</span>{d.fuel}</span></div>}
                      {d.overnight && <div><div className="text-[11px] font-bold uppercase tracking-wider text-mute">Overnight</div>{d.overnight}</div>}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card title="Included"><List items={ride.inclusions} good /></Card>
            <Card title="Not included"><List items={ride.exclusions} /></Card>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Card title="Required riding gear" icon={<Backpack size={16} />}><List items={ride.gear} good /></Card>
            <Card title="Important safety information" icon={<ShieldAlert size={16} />}><ul className="space-y-2 text-sm text-ink/85">{ride.safety.map((s) => <li key={s} className="flex gap-2"><span className="text-accent">•</span> {s}</li>)}</ul></Card>
          </div>

          <Card title="Cancellation policy">
            <ul className="space-y-1.5 text-sm">
              <li className="flex justify-between gap-3"><span>{ride.policy.fullRefundDays}+ days before departure</span><strong>100% refund</strong></li>
              <li className="flex justify-between gap-3"><span>{ride.policy.partialDays}–{ride.policy.fullRefundDays - 1} days before</span><strong>{ride.policy.partialPct}% refund</strong></li>
              <li className="flex justify-between gap-3"><span>Less than {ride.policy.partialDays} days before</span><strong>No refund</strong></li>
            </ul>
            <p className="mt-2 text-[11px] text-mute">Refunds follow this policy automatically. Payments are a mock checkout for now, so no money moves.</p>
          </Card>

          <Card title="Organizer">
            <div className="flex items-start gap-3">
              <Avatar username={org?.id ?? 'x'} size={48} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><div className="text-base font-extrabold">{org?.name}</div><VerifiedBadge org={org} /></div>
                <p className="mt-1 text-sm text-mute">{org?.description}</p>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-mute"><span>{org?.yearsExperience} yrs experience</span>{org?.base && <span>Based in {org.base}</span>}{org?.contact && <span>Contact: {org.contact}</span>}</div>
                <p className="mt-2 text-[11px] text-mute">{org?.verifiedAt ? 'BikerSpot checked this organizer’s name and contact details. It doesn’t review each ride, so read the details and policy before booking.' : 'Not verified. Any rider can list rides on BikerSpot; this organizer’s details haven’t been checked.'}</p>
                <div className="mt-2 text-xs"><span className="font-semibold">Other rides:</span> {all.filter((r) => r.organizerId === ride.organizerId && r.id !== ride.id).map((r) => <Link key={r.id} to={`/book-rides/${r.id}`} className="mr-3 text-accent hover:underline">{r.title}</Link>)}{!all.some((r) => r.organizerId === ride.organizerId && r.id !== ride.id) && 'None yet'}</div>
              </div>
            </div>
          </Card>

          <Card title="Reviews">
            <p className="text-sm text-mute">No reviews yet. Reviews will open to riders with a completed booking on this ride.</p>
          </Card>

          {similar.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-extrabold">Similar rides</h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{similar.map((r) => <RideCard key={r.id} ride={r} compact />)}</div>
            </section>
          )}
        </div>

        <BookingPanel ride={ride} departures={upcoming} />
      </div>
    </BookPage>
  )
}

function BookingPanel({ ride, departures }: { ride: Ride; departures: Departure[] }) {
  const nav = useNavigate()
  const [depId, setDepId] = useState(departures[0]?.id ?? '')
  const [riders, setRiders] = useState(1)
  const dep = departures.find((d) => d.id === depId)
  const left = useDepartureLeft(dep)
  const max = Math.max(1, Math.min(ride.maxPerBooking, left))
  const n = Math.min(riders, max)
  const q = useMemo(() => quote(ride, n, {}), [ride, n])
  const sold = !dep || left === 0
  return (
    <aside className="lg:sticky lg:top-20 lg:self-start" aria-label="Booking">
      <div className="card p-5 shadow-sm">
        <div className="flex items-end justify-between"><div><div className="text-[11px] text-mute">Price per rider</div><div className="text-3xl font-extrabold leading-none">{inr(ride.basePrice)}</div></div><div className={`text-xs font-bold ${sold ? 'text-bad' : left <= 4 ? 'text-warn-strong' : 'text-mute'}`}>{sold ? 'Sold out' : `${left} seats left`}</div></div>
        {departures.length === 0 ? (
          <p className="mt-4 rounded-lg bg-surface-2 p-3 text-sm text-mute">No upcoming departures are open for booking.</p>
        ) : (
          <>
            <label className="mt-4 block text-xs font-bold">Departure date
              <select className="input mt-1" value={depId} onChange={(e) => { setDepId(e.target.value); setRiders(1) }}>
                {departures.map((d) => <option key={d.id} value={d.id}>{fmtDay(d.date)} — {daysAway(d.date)}</option>)}
              </select>
            </label>
            {dep && <div className="mt-1 flex items-center gap-1.5 text-[11px] text-mute"><CalendarDays size={12} /> Returns {fmtShort(addDay(dep.date, ride.days - 1))}</div>}
            <div className="mt-3 flex items-center justify-between"><span className="text-xs font-bold">Riders</span>
              <div className="flex items-center gap-3" role="group" aria-label="Number of riders">
                <button className="grid h-8 w-8 place-items-center rounded-full border border-line hover:bg-surface-2 disabled:opacity-40" aria-label="Fewer riders" disabled={n <= 1} onClick={() => setRiders(n - 1)}>–</button>
                <span className="w-5 text-center font-bold" aria-live="polite">{n}</span>
                <button className="grid h-8 w-8 place-items-center rounded-full border border-line hover:bg-surface-2 disabled:opacity-40" aria-label="More riders" disabled={n >= max} onClick={() => setRiders(n + 1)}>+</button>
              </div>
            </div>
            <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">
              <Row k={`${inr(q.perRider)} × ${n} rider${n > 1 ? 's' : ''}`} v={inr(q.base)} />
              <Row k="Platform fee (2.5%)" v={inr(q.platformFee)} />
              <Row k="GST (5%)" v={inr(q.gst)} />
              <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold"><dt>Total</dt><dd>{inr(q.total)}</dd></div>
            </dl>
            <p className="mt-1 text-[11px] text-mute">Add-ons are chosen at checkout. The final price is confirmed by BikerSpot when you book.</p>
            <button className="btn btn-primary mt-4 w-full !py-3" disabled={sold} onClick={() => nav(`/book-rides/${ride.id}/book?departure=${depId}&riders=${n}`)}>{sold ? 'Sold out' : 'Book Now'}</button>
          </>
        )}
      </div>
    </aside>
  )
}
const addDay = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)

const Card = ({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) => (
  <section className="card p-5"><h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">{icon && <span className="text-accent">{icon}</span>}{title}</h2>{children}</section>
)
const Fact = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) => (
  <div className="card p-3.5"><div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-mute">{icon} {label}</div><div className="mt-1 text-[15px] font-extrabold leading-tight">{value}</div></div>
)
const Info2 = ({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) => (
  <div className="flex gap-2.5"><span className="mt-0.5 text-accent">{icon}</span><div><dt className="text-[11px] font-bold uppercase tracking-wider text-mute">{k}</dt><dd className="text-sm">{v}</dd></div></div>
)
const List = ({ items, good }: { items: string[]; good?: boolean }) => (
  <ul className="space-y-2 text-sm">{items.map((i) => <li key={i} className="flex gap-2">{good ? <Check size={16} className="mt-0.5 shrink-0 text-good" /> : <X size={16} className="mt-0.5 shrink-0 text-bad" />} {i}</li>)}</ul>
)
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between gap-3"><dt className="text-mute">{k}</dt><dd className="font-medium">{v}</dd></div>

