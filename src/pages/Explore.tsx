import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Bookmark, Clock, ImageIcon, Info, MapPin, Mountain, Play, Plus, Route as RouteIcon, Share2, Star, Trophy } from 'lucide-react'
import { PlannerMapView } from '../planner/ui/PlannerMapView'
import { pointsFor } from '../planner/points'
import { Avatar, Empty, Field, Modal, VerificationTag, fmtHours } from '../components/ui'
import { collections, destById, routeById, routes } from '../data/destinations'
import { bikes } from '../data/bikes'
import { deriveStamps, levelLabel, useStore } from '../store'
import { logRide } from '../rides/api'
import { validateRide } from '../rides/map'

// The old Explore search page was replaced by the AI Ride Planner (src/planner). The route detail, Bike Passport and
// ride-logging pieces below stay here because Profile, Community and Search link to them.

export function PassportPage() {
  return (
    <div>
      <Link to="/explore" className="mb-3 inline-block text-sm text-mute hover:text-ink">← Back to AI Ride Planner</Link>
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
  if (!route) return <Empty title="Route not found" action={<Link className="btn btn-primary" to="/explore">Back to AI Ride Planner</Link>} />
  const from = destById(route.from)!
  const to = destById(route.to)!
  const saved = s.savedRoutes.includes(route.id)
  const stops = [from, ...route.via.map((v) => destById(v)!), to]
  const myRides = s.rides.filter((r) => r.routeId === route.id)

  return (
    <div>
      <Link to="/explore" className="mb-3 inline-block text-sm text-mute hover:text-ink">← Back to AI Ride Planner</Link>
      <div className="card mb-5 overflow-hidden">
        <div className="relative h-60 sm:h-80"><PlannerMapView points={pointsFor([route.from, ...route.via, route.to])} services={[]} /></div>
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
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="Log a ride" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const k = Number(km)
          const invalid = validateRide({ km: k, date, routeKm: route.km, today })
          if (invalid) return setErr(invalid)
          setBusy(true)
          setErr('')
          try {
            const saved = await logRide({ routeId: rid, title: title.trim() || route.name, date, km: k, hours: hours ? Number(hours) : undefined, bikeId: bikeId || undefined, visibility })
            s.addRide(saved)
            onClose()
          } catch (e2) {
            setErr(e2 instanceof Error ? e2.message : 'Couldn’t save your ride. Try again.')
            setBusy(false)
          }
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
        <div className="rounded-xl border border-warn/30 bg-warn-soft p-3 text-xs text-warn-ink">Manually logged rides are labelled <strong>Manual · unverified</strong>. They count toward your statistics but are never shown as GPS-verified.</div>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Log ride'}</button></div>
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
