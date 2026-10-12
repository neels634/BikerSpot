import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import { Hero, Modal, Tabs } from '../../components/ui'
import { useStore } from '../../store'
import { daysUntil, seatsLeft } from '../service.ts'
import { useBookingStore, useMyOrganizer } from '../store.ts'
import { BookPage, Loading, fmtDay, hueFor, inr } from '../ui.tsx'

type Tab = 'rides' | 'bookings' | 'profile'

export default function OrganizerPage() {
  const org = useMyOrganizer()
  return (
    <BookPage title="Organizer dashboard" sub="Publish and manage your own motorcycle tours"
      right={org && <Link to="/book-rides/organizer/new" className="btn btn-primary !py-2"><Plus size={15} /> Create a ride</Link>}>
      <div className="mb-5 flex items-start gap-2 rounded-xl border border-warn-line bg-warn-soft p-3 text-xs text-warn-ink">
        <ShieldAlert size={15} className="mt-0.5 shrink-0" />
        <span>Any signed-in rider can open an organizer profile and publish rides. Organizers that BikerSpot has checked show a <strong>Verified organizer</strong> badge; rides themselves aren’t reviewed. Payments are a mock checkout until a payment gateway is connected.</span>
      </div>
      <Loading>{org ? <Dashboard /> : <Setup />}</Loading>
    </BookPage>
  )
}

function Setup() {
  const create = useBookingStore((s) => s.createOrganizer)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [yearsExperience, setYears] = useState(1)
  const [base, setBase] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form className="card mx-auto max-w-xl space-y-4 p-5" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await create({ name, description, yearsExperience, base }); setBusy(false); if (!r.ok) setErr(r.error) }}>
      <div><h2 className="text-lg font-extrabold">Create your organizer profile</h2><p className="text-xs text-mute">This is how riders will see you on your rides.</p></div>
      {err && <div role="alert" className="text-sm text-bad">{err}</div>}
      <label className="block text-xs font-semibold text-mute">Organizer or club name<input className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
      <label className="block text-xs font-semibold text-mute">About you<textarea className="input mt-1" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-semibold text-mute">Years of experience<input type="number" min={0} max={60} className="input mt-1" value={yearsExperience} onChange={(e) => setYears(Number(e.target.value))} /></label>
        <label className="block text-xs font-semibold text-mute">Based in<input className="input mt-1" value={base} onChange={(e) => setBase(e.target.value)} /></label>
      </div>
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Creating…' : 'Create organizer profile'}</button>
    </form>
  )
}

function Dashboard() {
  const userId = useStore((s) => s.userId)
  const org = useMyOrganizer()!
  const all = useBookingStore((s) => s.rides)
  const rides = useMemo(() => all.filter((r) => r.ownerId === userId), [all, userId])
  const bookings = useBookingStore((s) => s.bookings)
  const setSeats = useBookingStore((s) => s.setSeats)
  const cancelRide = useBookingStore((s) => s.cancelRide)
  const update = useBookingStore((s) => s.updateOrganizer)
  const [tab, setTab] = useState<Tab>('rides')
  const [confirm, setConfirm] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const now = Date.now()
  const mine = bookings.filter((b) => rides.some((r) => r.id === b.rideId))
  const active = mine.filter((b) => b.status === 'confirmed')
  const stats = {
    rides: rides.filter((r) => r.status === 'active').length,
    departures: rides.filter((r) => r.status === 'active').flatMap((r) => r.departures).filter((d) => daysUntil(d.date, now) >= 1).length,
    bookings: active.length,
    riders: active.reduce((n, b) => n + b.riders.length, 0),
    revenue: active.reduce((n, b) => n + b.quote.total, 0),
  }
  return (
    <div>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {([['Active rides', stats.rides], ['Open departures', stats.departures], ['Bookings', stats.bookings], ['Riders booked', stats.riders], ['Mock revenue', inr(stats.revenue)]] as const).map(([k, v]) => (
          <div key={k} className="card p-3.5"><div className="text-[10px] font-bold uppercase tracking-wider text-mute">{k}</div><div className="mt-1 text-2xl font-extrabold leading-none">{v}</div></div>
        ))}
      </div>
      <VerificationCard />
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: 'rides', label: `My rides (${rides.length})` }, { id: 'bookings', label: `Bookings (${mine.length})` }, { id: 'profile', label: 'Profile' }]} />
      {msg && <div role="status" className={`mb-3 rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-good-soft text-good-ink' : 'bg-bad-soft text-bad'}`}>{msg.text}</div>}

      {tab === 'rides' && (rides.length === 0 ? (
        <div className="card grid place-items-center gap-1 px-6 py-14 text-center"><div className="font-bold">You haven’t published a ride yet</div><p className="max-w-sm text-sm text-mute">Create a ride with an itinerary, departure dates and seat capacity. It appears in Discover straight away.</p><Link to="/book-rides/organizer/new" className="btn btn-primary mt-3"><Plus size={15} /> Create a ride</Link></div>
      ) : (
        <div className="space-y-4">
          {rides.map((r) => (
            <article key={r.id} className="card overflow-hidden">
              <div className="flex flex-col sm:flex-row">
                <Hero hue={hueFor(r)} photo={r.images[0]} className="h-28 sm:h-auto sm:w-44 sm:shrink-0" />
                <div className="min-w-0 flex-1 p-4">
                  <div className="flex flex-wrap items-center gap-2"><Link to={`/book-rides/${r.id}`} className="text-base font-extrabold hover:text-accent">{r.title}</Link><span className={`tag ${r.status === 'active' ? 'bg-good-soft text-good-ink' : 'bg-bad-soft text-bad'}`}>{r.status}</span></div>
                  <div className="text-xs text-mute">{r.from} → {r.destination} · {inr(r.basePrice)} per rider</div>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-xs">
                      <thead className="text-mute"><tr><th className="py-1 font-semibold">Departure</th><th className="font-semibold">Capacity</th><th className="font-semibold">Booked</th><th className="font-semibold">Left</th></tr></thead>
                      <tbody>
                        {r.departures.map((d) => (
                          <tr key={d.id} className="border-t border-line">
                            <td className="py-1.5">{fmtDay(d.date)}</td>
                            <td><SeatEditor value={d.seatsTotal} disabled={r.status !== 'active'} onSave={async (v) => { const res = await setSeats(r.id, d.id, v); setMsg(res.ok ? { ok: true, text: 'Seat capacity updated.' } : { ok: false, text: res.error }) }} /></td>
                            <td>{d.booked}</td><td>{seatsLeft(d)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.status === 'active' && <Link to={`/book-rides/organizer/${r.id}/edit`} className="btn btn-ghost !py-1.5"><Pencil size={14} /> Edit</Link>}
                    {r.status === 'active' && <button className="btn btn-danger !py-1.5" onClick={() => setConfirm(r.id)}><Trash2 size={14} /> Cancel ride</button>}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ))}

      {tab === 'bookings' && (mine.length === 0 ? <div className="card p-10 text-center text-sm text-mute">No bookings on your rides yet.</div> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-surface-2 text-xs text-mute"><tr><th className="p-3 font-semibold">Reference</th><th className="font-semibold">Ride</th><th className="font-semibold">Departure</th><th className="font-semibold">Lead rider</th><th className="font-semibold">Riders</th><th className="font-semibold">Total</th><th className="font-semibold">Status</th></tr></thead>
            <tbody>
              {mine.map((b) => {
                const r = rides.find((x) => x.id === b.rideId)!
                const d = r.departures.find((x) => x.id === b.departureId)
                return (
                  <tr key={b.ref} className="border-t border-line">
                    <td className="p-3 font-mono text-xs font-bold">{b.ref}</td><td>{r.title}</td><td>{d ? fmtDay(d.date) : '—'}</td>
                    <td>{b.riders[0]?.fullName}<div className="text-[11px] text-mute">{b.riders[0]?.phone}</div></td><td>{b.riders.length}</td><td>{inr(b.quote.total)}</td>
                    <td><span className={`tag capitalize ${b.status === 'confirmed' ? 'bg-good-soft text-good-ink' : 'bg-bad-soft text-bad'}`}>{b.status}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}

      {tab === 'profile' && <ProfileEditor org={org} onSave={async (p) => { const r = await update(p); setMsg(r.ok ? { ok: true, text: 'Profile saved.' } : { ok: false, text: r.error }) }} />}

      {confirm && (
        <Modal title="Cancel this ride?" onClose={() => setConfirm(null)}>
          <div className="space-y-3 text-sm">
            <p>This cancels the ride for everyone. Every confirmed booking is cancelled with a <strong>full (simulated) refund</strong> and its seats released. This can’t be undone.</p>
            <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={() => setConfirm(null)}>Keep ride</button>
              <button className="btn btn-primary !bg-bad" onClick={async () => { const id = confirm; setConfirm(null); const r = await cancelRide(id); setMsg(r.ok ? { ok: true, text: `Ride cancelled. ${r.value} booking${r.value === 1 ? '' : 's'} refunded (mock).` } : { ok: false, text: r.error }) }}>Cancel ride</button></div>
          </div>
        </Modal>
      )}
      <p className="mt-6 text-xs text-mute">Rider details are shown only to you, as the organizer. Revenue is the total of mock payments; no money has moved.</p>
    </div>
  )
}

function SeatEditor({ value, disabled, onSave }: { value: number; disabled: boolean; onSave: (v: number) => void }) {
  const [v, setV] = useState(String(value))
  const dirty = Number(v) !== value
  return (
    <span className="inline-flex items-center gap-1.5">
      <input aria-label="Seat capacity" type="number" min={1} max={60} disabled={disabled} className="input !h-7 !w-16 !px-2 !py-0 !text-xs" value={v} onChange={(e) => setV(e.target.value)} />
      {dirty && <button className="btn btn-primary !px-2.5 !py-0.5 !text-[11px]" onClick={() => onSave(Number(v))}>Save</button>}
    </span>
  )
}

function VerificationCard() {
  const org = useMyOrganizer()!
  const request = useBookingStore((s) => s.requestVerification)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (org.verifiedAt) {
    return (
      <div className="card mb-5 flex flex-wrap items-center gap-3 p-4">
        <BadgeCheck size={22} className="text-good" />
        <div className="min-w-0 flex-1"><div className="font-bold">Verified organizer</div><div className="text-xs text-mute">Verified on {fmtDay(org.verifiedAt.slice(0, 10))}. Changing your organizer name or contact removes the badge until it’s checked again.</div></div>
      </div>
    )
  }
  return (
    <div className="card mb-5 flex flex-wrap items-center gap-3 p-4">
      <ShieldAlert size={22} className="text-warn-strong" />
      <div className="min-w-0 flex-1">
        <div className="font-bold">Not verified yet</div>
        <div className="text-xs text-mute">
          {org.verificationRequestedAt
            ? `Requested on ${fmtDay(org.verificationRequestedAt.slice(0, 10))}. BikerSpot will check your organizer name and contact details; you’ll get a notification when you’re verified.`
            : 'Riders see a Verified badge on organizers BikerSpot has checked. Add a public contact in Profile, then ask for a check.'}
        </div>
        {err && <div role="alert" className="mt-1 text-xs text-bad">{err}</div>}
      </div>
      {!org.verificationRequestedAt && (
        <button className="btn btn-primary !py-2" disabled={busy || !org.contact} title={org.contact ? undefined : 'Add a public contact first'}
          onClick={async () => { setBusy(true); setErr(''); const r = await request(); setBusy(false); if (!r.ok) setErr(r.error) }}>
          {busy ? 'Sending…' : 'Request verification'}
        </button>
      )}
    </div>
  )
}

function ProfileEditor({ org, onSave }: { org: { name: string; description: string; yearsExperience: number; base: string; contact?: string; verifiedAt?: string | null }; onSave: (p: { name: string; description: string; yearsExperience: number; base: string; contact: string }) => void }) {
  const [p, setP] = useState({ name: org.name, description: org.description, yearsExperience: org.yearsExperience, base: org.base, contact: org.contact ?? '' })
  return (
    <form className="card max-w-xl space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); onSave(p) }}>
      <label className="block text-xs font-semibold text-mute">Organizer name<input className="input mt-1" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
      <label className="block text-xs font-semibold text-mute">About<textarea className="input mt-1" rows={3} value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-semibold text-mute">Years of experience<input type="number" min={0} className="input mt-1" value={p.yearsExperience} onChange={(e) => setP({ ...p, yearsExperience: Number(e.target.value) })} /></label>
        <label className="block text-xs font-semibold text-mute">Based in<input className="input mt-1" value={p.base} onChange={(e) => setP({ ...p, base: e.target.value })} /></label>
      </div>
      <label className="block text-xs font-semibold text-mute">Public contact (phone or email, shown to riders on your rides and bookings)<input className="input mt-1" value={p.contact} maxLength={120} onChange={(e) => setP({ ...p, contact: e.target.value })} /></label>
      {org.verifiedAt && (p.name !== org.name || p.contact !== (org.contact ?? '')) && (
        <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn-ink">Saving a new name or contact removes your Verified badge until BikerSpot checks it again.</p>
      )}
      <button className="btn btn-primary">Save profile</button>
    </form>
  )
}
