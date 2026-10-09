import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AlertCircle, Check, CreditCard, FlaskConical, Landmark, Loader2, Smartphone } from 'lucide-react'
import { Hero } from '../../components/ui'
import { bikes } from '../../data/bikes'
import { useStore } from '../../store'
import { mockProvider } from '../payment.ts'
import { EXPERIENCE, MAX_RIDERS_PER_BOOKING, daysUntil, experienceLabel, quote, validateParticipant } from '../service.ts'
import { useAllRides, useBookingStore } from '../store.ts'
import type { ExperienceId, Participant, Ride } from '../types.ts'
import { BookPage, daysAway, durationLabel, fmtDay, hueFor, inr, useDepartureLeft, useOrganizer } from '../ui.tsx'

const STEPS = ['Ride details', 'Rider information', 'Summary', 'Payment'] as const

const blank = (): Participant => ({ fullName: '', age: NaN, phone: '', email: '', emergencyName: '', emergencyPhone: '', bike: '', experience: 'lt1' })

export default function BookFlowPage() {
  const { id } = useParams()
  const rides = useAllRides()
  const ride = rides.find((r) => r.id === id)
  if (!ride || ride.status !== 'active') {
    return <BookPage title="Ride unavailable" back={{ to: '/book-rides', label: 'All rides' }}><div className="card p-10 text-center text-sm text-mute">This ride can’t be booked right now. <Link to="/book-rides" className="font-semibold text-accent hover:underline">Browse rides</Link></div></BookPage>
  }
  return <Flow key={ride.id} ride={ride} />
}

function Flow({ ride }: { ride: Ride }) {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const profile = useStore((s) => s.profile)
  const session = useStore((s) => s.session)!
  const garage = useStore((s) => s.garage)
  const book = useBookingStore((s) => s.book)
  const org = useOrganizer(ride.organizerId)
  const upcoming = useMemo(() => ride.departures.filter((d) => daysUntil(d.date, Date.now()) >= 1).sort((a, b) => a.date.localeCompare(b.date)), [ride])
  const [step, setStep] = useState(0)
  const [depId, setDepId] = useState(upcoming.find((d) => d.id === sp.get('departure'))?.id ?? upcoming[0]?.id ?? '')
  const dep = upcoming.find((d) => d.id === depId)
  const mineHere = useBookingStore((s) => s.bookings.find((b) => b.userId === session && b.status === 'confirmed' && b.departureId === depId))
  const left = useDepartureLeft(dep ?? { id: 'none', date: '', seatsTotal: 0, reserved: 0 })
  const cap = Math.max(1, Math.min(ride.maxPerBooking, MAX_RIDERS_PER_BOOKING, left))
  const [count, setCount] = useState(Math.max(1, Math.min(Number(sp.get('riders')) || 1, cap)))
  const n = Math.min(count, cap)
  const [addons, setAddons] = useState<Record<string, number>>({})
  const ownedBike = garage.find((g) => g.status === 'owned')
  const bikeName = ownedBike ? (() => { const b = bikes.find((x) => x.id === ownedBike.bikeId); return b ? `${b.brand} ${b.model}` : '' })() : ''
  const [riders, setRiders] = useState<Participant[]>(() => [{ ...blank(), fullName: profile.displayName, bike: bikeName, experience: '3to5' }])
  const [acks, setAcks] = useState({ gear: false, fit: false, terms: false })
  const [errors, setErrors] = useState<Record<number, Record<string, string>>>({})
  const [showAckErr, setShowAckErr] = useState(false)
  const [payErr, setPayErr] = useState('')
  const [paying, setPaying] = useState(false)
  const [method, setMethod] = useState<'upi' | 'card' | 'netbanking'>('upi')
  const key = useRef(crypto.randomUUID())

  const list = Array.from({ length: n }, (_, i) => riders[i] ?? blank())
  const q = useMemo(() => quote(ride, n, addons), [ride, n, addons])
  const setRider = (i: number, patch: Partial<Participant>) => setRiders(() => list.map((r, k) => (k === i ? { ...r, ...patch } : r)))

  const toStep2 = () => {
    if (!dep) return
    setRiders(list)
    setStep(1)
  }
  const toStep3 = () => {
    const errs: Record<number, Record<string, string>> = {}
    list.forEach((r, i) => { const e = validateParticipant(r, ride, i === 0); if (Object.keys(e).length) errs[i] = e })
    setErrors(errs)
    const ackOk = acks.gear && acks.fit && acks.terms
    setShowAckErr(!ackOk)
    if (Object.keys(errs).length === 0 && ackOk) setStep(2)
  }

  const pay = async (outcome: 'success' | 'decline') => {
    if (paying || !dep) return
    setPaying(true)
    setPayErr('')
    const provider = mockProvider(outcome)
    const charge = await provider.charge({ amount: q.total, currency: 'INR', idempotencyKey: key.current, description: ride.title })
    if (!charge.ok) { setPayErr(charge.error); setPaying(false); return }
    // Booking is created only after the payment succeeds, and the rules are re-checked atomically in the store.
    const res = book({ userId: session, rideId: ride.id, departureId: dep.id, riders: list, addons, idempotencyKey: key.current, payment: { mode: 'mock', transactionId: charge.transactionId } })
    if (!res.ok) { setPayErr(`${res.error} (Mock payment ${charge.transactionId} would be refunded automatically.)`); setPaying(false); return }
    nav(`/book-rides/bookings/${res.value.booking.ref}?new=1`, { replace: true })
  }

  if (upcoming.length === 0) {
    return <BookPage title="Book this ride" back={{ to: `/book-rides/${ride.id}`, label: ride.title }}><div className="card p-10 text-center text-sm text-mute">There are no open departures for this ride.</div></BookPage>
  }

  return (
    <BookPage title="Book your ride" sub={ride.title} back={{ to: `/book-rides/${ride.id}`, label: 'Ride details' }}>
      <ol className="mb-5 flex items-center gap-2 overflow-x-auto text-xs" aria-label="Booking steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2" aria-current={i === step ? 'step' : undefined}>
            <span className={`grid h-6 w-6 place-items-center rounded-full font-bold ${i < step ? 'bg-good text-white' : i === step ? 'bg-accent text-white' : 'bg-surface-2 text-mute'}`}>{i < step ? <Check size={13} /> : i + 1}</span>
            <span className={`whitespace-nowrap font-semibold ${i === step ? 'text-ink' : 'text-mute'}`}>{s}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-line" aria-hidden />}
          </li>
        ))}
      </ol>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="card p-5">
          {step === 0 && (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold">Choose your departure</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {upcoming.map((d) => <DepartureOption key={d.id} selected={d.id === depId} dep={d} onSelect={() => { setDepId(d.id); setCount(1) }} />)}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-bold">Number of riders</h3>
                <div className="flex items-center gap-3">
                  <button className="grid h-9 w-9 place-items-center rounded-full border border-line hover:bg-surface-2 disabled:opacity-40" aria-label="Fewer riders" disabled={n <= 1} onClick={() => setCount(n - 1)}>–</button>
                  <span className="w-6 text-center text-lg font-extrabold" aria-live="polite">{n}</span>
                  <button className="grid h-9 w-9 place-items-center rounded-full border border-line hover:bg-surface-2 disabled:opacity-40" aria-label="More riders" disabled={n >= cap} onClick={() => setCount(n + 1)}>+</button>
                  <span className="text-xs text-mute">{left} seat{left === 1 ? '' : 's'} left · max {Math.min(ride.maxPerBooking, MAX_RIDERS_PER_BOOKING)} per booking</span>
                </div>
              </div>
              {ride.addons.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-bold">Optional add-ons</h3>
                  <ul className="space-y-2">
                    {ride.addons.map((a) => {
                      const qty = addons[a.id] ?? 0
                      const max = a.unit === 'rider' ? n : 1
                      return (
                        <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
                          <div className="min-w-0 flex-1"><div className="text-sm font-semibold">{a.name}</div><div className="text-xs text-mute">{a.description} · {inr(a.price)}{a.unit === 'rider' ? ' per rider' : ' per booking'}</div></div>
                          {max === 1 ? (
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#b2814f]" checked={qty > 0} onChange={(e) => setAddons({ ...addons, [a.id]: e.target.checked ? 1 : 0 })} /> Add</label>
                          ) : (
                            <div className="flex items-center gap-2" role="group" aria-label={`${a.name} quantity`}>
                              <button className="grid h-7 w-7 place-items-center rounded-full border border-line disabled:opacity-40" disabled={qty <= 0} onClick={() => setAddons({ ...addons, [a.id]: qty - 1 })} aria-label={`Fewer ${a.name}`}>–</button>
                              <span className="w-4 text-center text-sm font-bold">{Math.min(qty, max)}</span>
                              <button className="grid h-7 w-7 place-items-center rounded-full border border-line disabled:opacity-40" disabled={qty >= max} onClick={() => setAddons({ ...addons, [a.id]: qty + 1 })} aria-label={`More ${a.name}`}>+</button>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
              {mineHere && <div role="alert" className="flex items-start gap-2 rounded-xl border border-warn-line bg-warn-soft p-3 text-sm text-warn-ink"><AlertCircle size={16} className="mt-0.5 shrink-0" /> You already have a booking for this departure (<Link className="font-semibold underline" to={`/book-rides/bookings/${mineHere.ref}`}>{mineHere.ref}</Link>). Choose another date or manage that booking.</div>}
              <div className="flex justify-end"><button className="btn btn-primary !px-7" disabled={!dep || left < 1 || !!mineHere} onClick={toStep2}>Continue</button></div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div><h2 className="text-lg font-extrabold">Rider information</h2><p className="text-xs text-mute">We only collect what the organizer needs to run the ride safely. Rider 1 is prefilled from your BikerSpot profile.</p></div>
              {list.map((r, i) => (
                <fieldset key={i} className="rounded-xl border border-line bg-surface p-4">
                  <legend className="px-1 text-sm font-extrabold">Rider {i + 1}{i === 0 ? ' (you)' : ''}</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <F label="Full name" err={errors[i]?.fullName}><input className="input" value={r.fullName} onChange={(e) => setRider(i, { fullName: e.target.value })} autoComplete="name" /></F>
                    <F label="Age" err={errors[i]?.age}><input className="input" type="number" min={18} max={75} value={Number.isNaN(r.age) ? '' : r.age} onChange={(e) => setRider(i, { age: e.target.value === '' ? NaN : Number(e.target.value) })} /></F>
                    <F label="Mobile number" err={errors[i]?.phone}><input className="input" inputMode="tel" placeholder="10-digit number" value={r.phone} onChange={(e) => setRider(i, { phone: e.target.value })} autoComplete="tel" /></F>
                    {i === 0 && <F label="Email" err={errors[i]?.email}><input className="input" type="email" value={r.email ?? ''} onChange={(e) => setRider(i, { email: e.target.value })} autoComplete="email" /></F>}
                    <F label="Emergency contact name" err={errors[i]?.emergencyName}><input className="input" value={r.emergencyName} onChange={(e) => setRider(i, { emergencyName: e.target.value })} /></F>
                    <F label="Emergency contact number" err={errors[i]?.emergencyPhone}><input className="input" inputMode="tel" value={r.emergencyPhone} onChange={(e) => setRider(i, { emergencyPhone: e.target.value })} /></F>
                    <F label="Motorcycle (make / model)" err={errors[i]?.bike}><input className="input" list="bike-list" placeholder="e.g. Royal Enfield Himalayan 450" value={r.bike} onChange={(e) => setRider(i, { bike: e.target.value })} /></F>
                    <F label="Riding experience" err={errors[i]?.experience}>
                      <select className="input" value={r.experience} onChange={(e) => setRider(i, { experience: e.target.value as ExperienceId })}>{EXPERIENCE.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                    </F>
                  </div>
                </fieldset>
              ))}
              <datalist id="bike-list">{bikes.map((b) => <option key={b.id} value={`${b.brand} ${b.model}`} />)}</datalist>
              <fieldset className="rounded-xl border border-line bg-surface p-4">
                <legend className="px-1 text-sm font-extrabold">Safety acknowledgements</legend>
                <div className="space-y-2 text-sm">
                  <Ack checked={acks.gear} onChange={(v) => setAcks({ ...acks, gear: v })}>Every rider will wear the required gear (certified helmet, jacket, gloves, boots) throughout the ride.</Ack>
                  <Ack checked={acks.fit} onChange={(v) => setAcks({ ...acks, fit: v })}>Every rider is medically fit to ride and will not ride under the influence of alcohol or drugs.</Ack>
                  <Ack checked={acks.terms} onChange={(v) => setAcks({ ...acks, terms: v })}>I accept the cancellation policy and the organizer’s safety rules for this ride.</Ack>
                </div>
                {showAckErr && <p role="alert" className="mt-2 text-xs text-bad">Please accept all three acknowledgements to continue.</p>}
              </fieldset>
              {Object.keys(errors).length > 0 && <p role="alert" className="flex items-center gap-1.5 text-sm text-bad"><AlertCircle size={15} /> Please fix the highlighted fields.</p>}
              <div className="flex justify-between"><button className="btn btn-ghost" onClick={() => setStep(0)}>Back</button><button className="btn btn-primary !px-7" onClick={toStep3}>Review booking</button></div>
            </div>
          )}

          {step === 2 && dep && (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold">Booking summary</h2>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <S k="Ride" v={ride.title} /><S k="Organizer" v={`${org?.name ?? ''}${org?.sample ? ' (sample)' : ''}`} />
                <S k="Departure" v={`${fmtDay(dep.date)} · ${durationLabel(ride)}`} /><S k="Riders" v={list.map((r) => r.fullName).join(', ')} />
              </dl>
              <PriceBreakdown q={q} />
              <p className="text-xs text-mute">Totals are recalculated on confirmation. Cancellation: full refund {ride.policy.fullRefundDays}+ days before departure, {ride.policy.partialPct}% from {ride.policy.partialDays} days.</p>
              <div className="flex justify-between"><button className="btn btn-ghost" onClick={() => setStep(1)}>Back</button><button className="btn btn-primary !px-7" onClick={() => setStep(3)}>Proceed to payment</button></div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="flex items-start gap-3 rounded-xl border border-warn-line bg-warn-soft p-4 text-sm text-warn-ink">
                <FlaskConical size={18} className="mt-0.5 shrink-0" />
                <div><strong>Mock checkout — development only.</strong> No payment gateway is configured. Nothing will be charged and no real payment is processed; the confirmation is a simulated booking.</div>
              </div>
              <h2 className="text-lg font-extrabold">Payment</h2>
              <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Payment method (mock)">
                {([['upi', 'UPI', Smartphone], ['card', 'Card', CreditCard], ['netbanking', 'Net banking', Landmark]] as const).map(([v, l, Icon]) => (
                  <button key={v} role="radio" aria-checked={method === v} onClick={() => setMethod(v)} className={`flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold ${method === v ? 'border-accent bg-accent-soft' : 'border-line bg-surface'}`}><Icon size={17} /> {l}<span className="ml-auto text-[10px] font-normal text-mute">mock</span></button>
                ))}
              </div>
              <p className="text-xs text-mute">No card or bank details are collected in this prototype.</p>
              {payErr && <div role="alert" className="flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/10 p-3 text-sm text-bad"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {payErr}</div>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button className="btn btn-ghost" onClick={() => setStep(2)} disabled={paying}>Back</button>
                <div className="flex flex-wrap gap-2">
                  <button className="btn btn-ghost" onClick={() => pay('decline')} disabled={paying}>Simulate declined payment</button>
                  <button className="btn btn-primary !px-6" onClick={() => pay('success')} disabled={paying}>{paying ? <><Loader2 size={15} className="animate-spin" /> Processing…</> : `Pay ${inr(q.total)} (mock)`}</button>
                </div>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start" aria-label="Your booking">
          <div className="card overflow-hidden">
            <Hero hue={hueFor(ride)} photo={ride.images[0]} className="h-28" />
            <div className="space-y-2 p-4 text-sm">
              <div className="font-extrabold leading-snug">{ride.title}</div>
              <div className="text-xs text-mute">{ride.from} → {ride.destination}</div>
              {dep && <div className="text-xs"><strong>{fmtDay(dep.date)}</strong> <span className="text-mute">({daysAway(dep.date)})</span></div>}
              <div className="text-xs text-mute">{n} rider{n > 1 ? 's' : ''} · {experienceLabel(ride.minExperience)} min. experience</div>
              <div className="flex items-baseline justify-between border-t border-line pt-3"><span className="text-xs text-mute">Total</span><span className="text-xl font-extrabold">{inr(q.total)}</span></div>
            </div>
          </div>
        </aside>
      </div>
    </BookPage>
  )
}

export function PriceBreakdown({ q }: { q: ReturnType<typeof quote> }) {
  return (
    <dl className="space-y-1.5 rounded-xl border border-line bg-surface p-4 text-sm">
      <div className="flex justify-between"><dt className="text-mute">{inr(q.perRider)} × {q.riders} rider{q.riders > 1 ? 's' : ''}</dt><dd>{inr(q.base)}</dd></div>
      {q.addonLines.map((l) => <div key={l.label} className="flex justify-between"><dt className="text-mute">{l.label}</dt><dd>{inr(l.amount)}</dd></div>)}
      <div className="flex justify-between"><dt className="text-mute">Platform fee (2.5%)</dt><dd>{inr(q.platformFee)}</dd></div>
      <div className="flex justify-between"><dt className="text-mute">GST (5%)</dt><dd>{inr(q.gst)}</dd></div>
      <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold"><dt>Total</dt><dd>{inr(q.total)}</dd></div>
    </dl>
  )
}

function DepartureOption({ dep, selected, onSelect }: { dep: { id: string; date: string; seatsTotal: number; reserved: number }; selected: boolean; onSelect: () => void }) {
  const left = useDepartureLeft(dep)
  return (
    <button onClick={onSelect} disabled={left === 0} aria-pressed={selected} className={`rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:bg-surface-2'}`}>
      <div className="text-sm font-bold">{fmtDay(dep.date)}</div>
      <div className="text-xs text-mute">{daysAway(dep.date)} · <span className={left === 0 ? 'font-semibold text-bad' : left <= 4 ? 'font-semibold text-warn-strong' : ''}>{left === 0 ? 'Sold out' : `${left} seats left`}</span></div>
    </button>
  )
}
const F = ({ label, err, children }: { label: string; err?: string; children: React.ReactNode }) => (
  <label className="block"><span className="mb-1 block text-xs font-semibold text-mute">{label}</span>{children}{err && <span role="alert" className="mt-1 block text-xs text-bad">{err}</span>}</label>
)
const Ack = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) => (
  <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[#b2814f]" checked={checked} onChange={(e) => onChange(e.target.checked)} /> <span>{children}</span></label>
)
const S = ({ k, v }: { k: string; v: string }) => <div><dt className="text-[11px] font-bold uppercase tracking-wider text-mute">{k}</dt><dd className="font-medium">{v}</dd></div>
