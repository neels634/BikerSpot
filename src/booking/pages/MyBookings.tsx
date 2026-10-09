import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CalendarDays, CheckCircle2, FlaskConical, Hash, Printer, Users } from 'lucide-react'
import { Hero, Modal, Tabs } from '../../components/ui'
import { useStore } from '../../store'
import { cancellationQuote, experienceLabel, findDeparture, statusOf } from '../service.ts'
import { useAllRides, useBookingStore } from '../store.ts'
import type { Booking, DisplayStatus, Ride } from '../types.ts'
import { BookPage, Loading, durationLabel, fmtDay, hueFor, inr, useOrganizer } from '../ui.tsx'
import { PriceBreakdown } from './BookFlow.tsx'

const STATUS_STYLE: Record<DisplayStatus, string> = { upcoming: 'bg-[#dcecf8] text-[#1c5f8f]', completed: 'bg-[#dff3ea] text-[#1c7a52]', cancelled: 'bg-[#fbe9e9] text-bad' }
const PAY_LABEL = { 'mock-paid': 'Mock payment — no money moved', 'mock-refunded': 'Mock refund — no money moved', 'mock-partially-refunded': 'Mock partial refund — no money moved' } as const

function useMine() {
  const userId = useStore((s) => s.userId)
  const bookings = useBookingStore((s) => s.bookings)
  const rides = useAllRides()
  const now = Date.now()
  return bookings
    .filter((b) => b.userId === userId) // organizers also receive bookings on their tours; this page is only yours
    .map((b) => {
      const ride = rides.find((r) => r.id === b.rideId)
      const dep = ride && findDeparture(ride, b.departureId)
      return ride && dep ? { b, ride, dep, status: statusOf(b, dep, now) } : null
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
}

export default function MyBookingsPage() {
  const mine = useMine()
  const [tab, setTab] = useState<DisplayStatus>('upcoming')
  const list = mine.filter((m) => m.status === tab).sort((a, b) => (tab === 'upcoming' ? a.dep.date.localeCompare(b.dep.date) : b.dep.date.localeCompare(a.dep.date)))
  const count = (s: DisplayStatus) => mine.filter((m) => m.status === s).length
  return (
    <BookPage title="My Bookings" sub="Your motorcycle tour bookings">
      <Loading>
      <Tabs<DisplayStatus> value={tab} onChange={setTab} tabs={[{ id: 'upcoming', label: `Upcoming (${count('upcoming')})` }, { id: 'completed', label: `Completed (${count('completed')})` }, { id: 'cancelled', label: `Cancelled (${count('cancelled')})` }]} />
      {list.length === 0 ? (
        <div className="card grid place-items-center gap-1 px-6 py-14 text-center">
          <CalendarDays size={40} className="mb-2 text-ink/30" strokeWidth={1.4} />
          <div className="font-bold">No {tab} bookings</div>
          <p className="max-w-sm text-sm text-mute">{tab === 'upcoming' ? 'Find your next adventure and it will show up here.' : tab === 'completed' ? 'Completed tours appear here after the departure date.' : 'Cancelled bookings appear here with their refund.'}</p>
          {tab === 'upcoming' && <Link to="/book-rides" className="btn btn-primary mt-3">Discover rides</Link>}
        </div>
      ) : (
        <div className="space-y-3">{list.map(({ b, ride, dep, status }) => <BookingCard key={b.ref} b={b} ride={ride} date={dep.date} status={status} />)}</div>
      )}
      <p className="mt-5 flex items-start gap-2 text-xs text-mute"><FlaskConical size={13} className="mt-0.5 shrink-0" /> Bookings are saved to your account and visible to the ride’s organizer. Payments and refunds are mock: no money moves.</p>
      </Loading>
    </BookPage>
  )
}

function BookingCard({ b, ride, date, status }: { b: Booking; ride: Ride; date: string; status: DisplayStatus }) {
  const cancel = useBookingStore((s) => s.cancel)
  const dep = findDeparture(ride, b.departureId)!
  const cq = cancellationQuote(b, ride, dep, Date.now())
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState('')
  return (
    <article className="card flex flex-col overflow-hidden sm:flex-row">
      <Hero hue={hueFor(ride)} photo={ride.images[0]} className="h-32 sm:h-auto sm:w-48 sm:shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-2"><span className={`tag capitalize ${STATUS_STYLE[status]}`}>{status}</span>{b.cancelReason === 'organizer' && <span className="tag bg-surface-2 text-mute">Cancelled by organizer</span>}</div>
        <Link to={`/book-rides/bookings/${b.ref}`} className="text-lg font-extrabold leading-snug hover:text-accent">{ride.title}</Link>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-mute">
          <span>{ride.destination}</span><span className="flex items-center gap-1"><CalendarDays size={13} /> {fmtDay(date)}</span><span className="flex items-center gap-1"><Users size={13} /> {b.riders.length} rider{b.riders.length > 1 ? 's' : ''}</span><span className="flex items-center gap-1"><Hash size={13} /> {b.ref}</span>
        </div>
        <div className="text-xs text-mute">{inr(b.quote.total)} · {PAY_LABEL[b.payment.status]}</div>
        {err && <div role="alert" className="text-xs text-bad">{err}</div>}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Link to={`/book-rides/bookings/${b.ref}`} className="btn btn-ghost !py-1.5">View Details</Link>
          {status === 'upcoming' && <button className="btn btn-danger !py-1.5" onClick={() => setConfirm(true)}>Cancel booking</button>}
        </div>
      </div>
      {confirm && <CancelModal b={b} refund={cq.refund} pct={cq.pct} onClose={() => setConfirm(false)} onConfirm={async () => { setConfirm(false); const r = await cancel(b.ref); if (!r.ok) setErr(r.error) }} />}
    </article>
  )
}

function CancelModal({ b, refund, pct, onClose, onConfirm }: { b: Booking; refund: number; pct: number; onClose: () => void; onConfirm: () => void }) {
  return (
    <Modal title="Cancel this booking?" onClose={onClose}>
      <div className="space-y-3 text-sm">
        <p>Booking <strong>{b.ref}</strong> will be cancelled and {b.riders.length} seat{b.riders.length > 1 ? 's' : ''} released.</p>
        <div className="rounded-xl bg-surface-2 p-3">
          <div className="flex justify-between"><span className="text-mute">Refund under the cancellation policy</span><strong>{pct}%</strong></div>
          <div className="flex justify-between"><span className="text-mute">Refund amount (mock)</span><strong>{inr(refund)}</strong></div>
        </div>
        <p className="flex items-start gap-1.5 text-xs text-mute"><FlaskConical size={13} className="mt-0.5 shrink-0" /> Prototype: no money moves — the refund is simulated.</p>
        <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={onClose}>Keep booking</button><button className="btn btn-primary !bg-bad hover:!bg-[#bf3b3b]" onClick={onConfirm}>Yes, cancel</button></div>
      </div>
    </Modal>
  )
}

export function BookingDetailPage() {
  const { ref } = useParams()
  const [sp] = useSearchParams()
  const mine = useMine()
  const cancel = useBookingStore((s) => s.cancel)
  const found = mine.find((m) => m.b.ref === ref)
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState('')
  const org = useOrganizer(found?.ride.organizerId ?? '')
  const status0 = useBookingStore((s) => s.status)
  if (status0 !== 'ready') return <BookPage title="Booking" back={{ to: '/book-rides/bookings', label: 'My Bookings' }}><Loading>{null}</Loading></BookPage>
  if (!found) {
    // Same message whether it doesn't exist or belongs to someone else.
    return <BookPage title="Booking not found" back={{ to: '/book-rides/bookings', label: 'My Bookings' }}><div className="card p-10 text-center text-sm text-mute">We couldn’t find that booking in your account.</div></BookPage>
  }
  const { b, ride, dep, status } = found
  const cq = cancellationQuote(b, ride, dep, Date.now())
  const isNew = sp.get('new') === '1'
  return (
    <BookPage title={ride.title} sub={`Booking ${b.ref}`} back={{ to: '/book-rides/bookings', label: 'My Bookings' }}
      right={<button className="btn btn-ghost !py-1.5" onClick={() => window.print()}><Printer size={14} /> Print</button>}>
      {isNew && status === 'upcoming' && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-good/30 bg-[#e6f5ee] p-4 text-sm text-[#175f40]">
          <CheckCircle2 size={22} className="shrink-0" />
          <div><strong className="block text-base">Booking confirmed</strong>Your reference is <strong>{b.ref}</strong>. Your seat is reserved and the organizer can see your booking. Payment was a mock checkout, so nothing was charged.</div>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <section className="card overflow-hidden">
            <Hero hue={hueFor(ride)} photo={ride.images[0]} className="h-40" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Item k="Status"><span className={`tag capitalize ${STATUS_STYLE[status]}`}>{status}</span></Item>
              <Item k="Booking reference"><span className="font-mono font-bold">{b.ref}</span></Item>
              <Item k="Route">{ride.from} → {ride.destination}</Item>
              <Item k="Departure">{fmtDay(dep.date)} · {durationLabel(ride)}</Item>
              <Item k="Organizer">{org?.name}{org?.contact && <span className="block text-xs font-normal text-mute">{org.contact}</span>}</Item>
              <Item k="Booked on">{new Date(b.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Item>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-lg font-extrabold">Riders ({b.riders.length})</h2>
            <ul className="divide-y divide-line">
              {b.riders.map((r, i) => (
                <li key={i} className="py-3 text-sm first:pt-0 last:pb-0">
                  <div className="font-bold">{r.fullName} {i === 0 && <span className="tag ml-1 bg-surface-2 text-mute">Lead rider</span>}</div>
                  <div className="text-xs text-mute">{r.bike} · {experienceLabel(r.experience)} · age {r.age}</div>
                  <div className="text-xs text-mute">Emergency: {r.emergencyName} ({r.emergencyPhone})</div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-lg font-extrabold">Itinerary</h2>
            <ol className="space-y-2 text-sm">{ride.itinerary.map((d) => <li key={d.day}><strong>Day {d.day}:</strong> {d.title} <span className="text-mute">({d.km ? `${d.km} km` : 'no riding'})</span></li>)}</ol>
            <Link to={`/book-rides/${ride.id}`} className="mt-3 inline-block text-sm font-semibold text-accent hover:underline">View full ride details</Link>
          </section>
        </div>

        <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <PriceBreakdown q={b.quote} />
          <section className="card p-4 text-sm">
            <div className="font-bold">Payment</div>
            <div className="mt-1 text-xs text-mute">{PAY_LABEL[b.payment.status]} · {b.payment.transactionId}</div>
            {b.refund && <div className="mt-2 text-xs">Refund: <strong>{b.refund.pct}%</strong> ({inr(b.refund.amount)}) {b.cancelReason === 'organizer' && '— cancelled by the organizer'}</div>}
          </section>
          <section className="card p-4 text-sm">
            <div className="mb-2 font-bold">Cancellation</div>
            {status === 'upcoming' ? (
              <>
                <p className="text-xs text-mute">{cq.daysLeft} days to departure → <strong className="text-ink">{cq.pct}% refund</strong> ({inr(cq.refund)}, simulated) if you cancel now.</p>
                {cq.pct < 100 && <p className="mt-1 flex items-start gap-1 text-xs text-[#b4691a]"><AlertTriangle size={13} className="mt-0.5 shrink-0" /> Full refund is only available {ride.policy.fullRefundDays}+ days before departure.</p>}
                {err && <p role="alert" className="mt-1 text-xs text-bad">{err}</p>}
                <button className="btn btn-danger mt-3 w-full" onClick={() => setConfirm(true)}>Cancel booking</button>
              </>
            ) : status === 'completed' ? <p className="text-xs text-mute">This ride has departed, so it can’t be cancelled.</p> : <p className="text-xs text-mute">This booking was cancelled{b.cancelledAt ? ` on ${new Date(b.cancelledAt).toLocaleDateString('en-IN')}` : ''}.</p>}
          </section>
        </div>
      </div>
      {confirm && <CancelModal b={b} refund={cq.refund} pct={cq.pct} onClose={() => setConfirm(false)} onConfirm={async () => { setConfirm(false); const r = await cancel(b.ref); if (!r.ok) setErr(r.error) }} />}
    </BookPage>
  )
}
const Item = ({ k, children }: { k: string; children: React.ReactNode }) => <div><div className="text-[11px] font-bold uppercase tracking-wider text-mute">{k}</div><div className="text-sm font-medium">{children}</div></div>
