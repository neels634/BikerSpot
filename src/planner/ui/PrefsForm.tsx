import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Crosshair, MapPin, Plus, RotateCcw, Sparkles, TriangleAlert, User, X } from 'lucide-react'
import { bikes } from '../../data/bikes.ts'
import { destinations } from '../../data/destinations.ts'
import { useStore } from '../../store.ts'
import { useAllRides } from '../../booking/store.ts'
import { BIKE_CATEGORY_TO_CLASS, BIKE_CLASSES, DEST_EXAMPLES, DEST_MODES, DISTANCES, DURATIONS, EXPERIENCE, GROUPS, INTERESTS, ROAD_PREFS, bikeClassLabel, interestLabel } from '../catalog.ts'
import { leg, nearestDest, resolvePlace } from '../geo.ts'
import { DETOURS, SPOT_TYPES } from '../along.ts'
import type { DetourId, InterestId, RidePrefs, RoadPrefId, SpotType } from '../types.ts'
import { Chip, Label, Section, Seg, darkInput } from './kit.tsx'

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
const MAX_STOPS = 5

/** Road distance of start → stops → destination (and back on a round trip), or null while a place isn't recognised. */
function routeDistance(p: RidePrefs): { km: number; minutes: number; estimate: boolean } | null {
  if (p.destMode !== 'specific') return null
  const ids = [p.startText, ...(p.via ?? []).filter((v) => v.trim()), p.destText].map((t) => resolvePlace(t))
  if (ids.some((r) => r?.kind !== 'place')) return null
  const seq = ids.map((r) => (r as Extract<NonNullable<typeof r>, { kind: 'place' }>).dest.id).filter((id, i, a) => id !== a[i - 1])
  if (p.tripType === 'round') seq.push(seq[0])
  const legs = seq.slice(0, -1).map((a, i) => leg(a, seq[i + 1]))
  return { km: Math.round(legs.reduce((a, l) => a + l.km, 0)), minutes: Math.round(legs.reduce((a, l) => a + l.hours, 0) * 60), estimate: legs.some((l) => l.basis !== 'routed') }
}

function summaries(p: RidePrefs) {
  const dist = p.distance === 'custom' ? `~${p.customKm} km` : DISTANCES.find((d) => d.id === p.distance)?.label
  const dur = p.duration === 'custom' ? `${p.customDays} day${p.customDays === 1 ? '' : 's'}` : DURATIONS.find((d) => d.id === p.duration)?.label
  const mode = DEST_MODES.find((m) => m.id === p.destMode)?.label
  return {
    route: `${p.startText || '—'} · ${p.destMode === 'specific' ? `to ${p.destText || '—'}${(p.via ?? []).filter((v) => v.trim()).length ? ` via ${(p.via ?? []).filter((v) => v.trim()).join(', ')}` : ''}` : mode}${p.destMode === 'loop' ? '' : p.tripType === 'round' ? ' · round trip' : ' · one-way'}`,
    when: `${p.destMode === 'specific' ? 'distance from your route' : dist} · ${dur}`,
    style: `${p.interests.length} interest${p.interests.length === 1 ? '' : 's'} · ${p.roads.length} road preference${p.roads.length === 1 ? '' : 's'}${p.must.length + (p.breakfast ? 1 : 0) ? ` · ${p.must.length + (p.breakfast ? 1 : 0)} refinement${p.must.length + (p.breakfast ? 1 : 0) === 1 ? '' : 's'}` : ''}`,
    rider: `${EXPERIENCE.find((e) => e.id === p.experience)?.label} · ${bikeClassLabel(p.bikeClass)} · ${GROUPS.find((g) => g.id === p.group)?.label}`,
  }
}

export function PrefsForm({ prefs, onChange, onGenerate, onReset, busy }: { prefs: RidePrefs; onChange: (p: RidePrefs) => void; onGenerate: () => void; onReset: () => void; busy: boolean }) {
  const s = useStore()
  const rides = useAllRides()
  const [open, setOpen] = useState<Record<number, boolean>>({ 1: true, 2: true })
  const [locNote, setLocNote] = useState('')
  const [locBusy, setLocBusy] = useState(false)
  const set = (patch: Partial<RidePrefs>) => onChange({ ...prefs, ...patch })
  const sum = summaries(prefs)
  const startOk = resolvePlace(prefs.startText)
  const destOk = prefs.destText.trim() ? resolvePlace(prefs.destText) : null
  const garage = useMemo(() => s.garage.filter((g) => g.status !== 'dream').map((g) => ({ g, bike: bikes.find((b) => b.id === g.bikeId) })).filter((x) => x.bike), [s.garage])
  const profileHome = resolvePlace(s.profile.location)
  const tours = rides.filter((r) => r.status === 'active').length

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) { s.say('Your browser can’t share a location — type a starting point instead'); return }
    setLocBusy(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const n = nearestDest(pos.coords.latitude, pos.coords.longitude)
        set({ startText: n.dest.name })
        setLocNote(n.km <= 3 ? `Using ${n.dest.name}.` : `Nearest place the prototype knows is ${n.dest.name} (~${n.km} km from you).`)
        setLocBusy(false)
      },
      () => { setLocNote('Location permission wasn’t granted — no problem, just type or pick a starting point.'); setLocBusy(false) },
      { timeout: 8000 },
    )
  }

  const bikeValue = prefs.garageId ? `g:${prefs.garageId}` : `c:${prefs.bikeClass}`
  const pickBike = (v: string) => {
    if (v.startsWith('g:')) {
      const entry = garage.find((x) => x.g.id === v.slice(2))
      if (entry) set({ garageId: entry.g.id, bikeClass: BIKE_CATEGORY_TO_CLASS[entry.bike!.category] ?? 'adventure' })
    } else set({ garageId: '', bikeClass: v.slice(2) as RidePrefs['bikeClass'] })
  }
  const picked = garage.find((x) => x.g.id === prefs.garageId)
  const toggleSec = (n: number) => setOpen({ ...open, [n]: !open[n] })
  const via = prefs.via ?? []
  const setVia = (v: string[]) => set({ via: v.slice(0, MAX_STOPS) })
  const moveVia = (i: number, d: -1 | 1) => { const v = [...via]; [v[i], v[i + d]] = [v[i + d], v[i]]; setVia(v) }
  const routeDist = routeDistance(prefs)
  const tripLocked = prefs.destMode === 'loop'

  return (
    <form
      className="space-y-3 rounded-2xl border border-white/10 bg-night-2 p-4 text-white sm:p-5"
      onSubmit={(e) => { e.preventDefault(); onGenerate() }}
      aria-label="Ride preferences"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-extrabold">Set your ride preferences</h2>
        <button type="button" onClick={onReset} className="flex items-center gap-1.5 text-xs font-medium text-white/60 hover:text-white"><RotateCcw size={13} /> Reset</button>
      </div>

      <Section n={1} title="Where are you riding?" summary={sum.route} open={!!open[1]} onToggle={() => toggleSec(1)}>
        <div>
          <Label hint="Current location, a city, a specific point or any custom place">Starting location</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <MapPin size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
              <input className={`${darkInput} !pl-9`} list="planner-places" value={prefs.startText} onChange={(e) => set({ startText: e.target.value })} placeholder="e.g. Pune, Kothrud, Mumbai…" aria-label="Starting location" autoComplete="off" />
            </div>
            <button type="button" onClick={useMyLocation} disabled={locBusy} className="btn !border !border-white/10 !bg-night !text-white hover:!bg-white/5"><Crosshair size={15} /> {locBusy ? 'Locating…' : 'Use my location'}</button>
            {profileHome?.kind === 'place' && profileHome.dest.name !== prefs.startText && (
              <button type="button" onClick={() => set({ startText: profileHome.dest.name })} className="btn !border !border-white/10 !bg-night !text-white hover:!bg-white/5"><User size={15} /> {profileHome.dest.name} (profile)</button>
            )}
          </div>
          <datalist id="planner-places">{destinations.map((d) => <option key={d.id} value={d.name} />)}</datalist>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs" role="status">
            {startOk?.kind === 'place' ? <><Check size={13} className="text-good" /> <span className="text-white/70">Recognised: {startOk.dest.name}, {startOk.dest.region}</span></>
              : <><TriangleAlert size={13} className="text-warn" /> <span className="text-white/70">Not in the prototype’s place list yet — pick a suggestion as you type. Using your location is optional; nothing is requested unless you tap the button.</span></>}
          </p>
          {locNote && <p className="mt-1 text-xs text-white/60">{locNote}</p>}
        </div>

        <div>
          <Label>Destination preference</Label>
          <Seg label="Destination preference" value={prefs.destMode} onChange={(v) => set({ destMode: v, tripType: v === 'loop' ? 'round' : v === 'open' ? 'oneway' : prefs.tripType })} options={DEST_MODES} />
        </div>

        {prefs.destMode === 'specific' && (
          <>
            <div>
              <Label hint="places you want to ride through, in order — optional">Stops on the way</Label>
              <ol className="space-y-2" aria-label="Stops on the way">
                {via.map((v, i) => {
                  const r = v.trim() ? resolvePlace(v) : null
                  return (
                    <li key={i}>
                      <div className="flex items-center gap-2">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-good/80 text-[11px] font-extrabold text-night">{i + 1}</span>
                        <input className={`${darkInput} flex-1`} list="planner-places" value={v} onChange={(e) => setVia(via.map((x, k) => (k === i ? e.target.value : x)))} placeholder="e.g. Wai, Bhor, a fort or a lake…" aria-label={`Stop ${i + 1}`} autoComplete="off" />
                        <button type="button" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 text-white/70 hover:bg-white/5 disabled:opacity-30" disabled={i === 0} onClick={() => moveVia(i, -1)} aria-label={`Move stop ${i + 1} up`}><ArrowUp size={15} /></button>
                        <button type="button" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 text-white/70 hover:bg-white/5 disabled:opacity-30" disabled={i === via.length - 1} onClick={() => moveVia(i, 1)} aria-label={`Move stop ${i + 1} down`}><ArrowDown size={15} /></button>
                        <button type="button" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 text-white/70 hover:bg-white/5" onClick={() => setVia(via.filter((_, k) => k !== i))} aria-label={`Remove stop ${i + 1}`}><X size={15} /></button>
                      </div>
                      {v.trim() && r?.kind !== 'place' && <p className="ml-8 mt-1 flex items-center gap-1.5 text-xs text-white/70"><TriangleAlert size={13} className="text-warn" /> {r?.kind === 'area' ? `“${v}” is an area — pick one place in it.` : 'Not in the prototype’s place list yet — pick a suggestion as you type.'}</p>}
                    </li>
                  )
                })}
              </ol>
              {via.length < MAX_STOPS
                ? <button type="button" onClick={() => setVia([...via, ''])} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-2 hover:underline"><Plus size={15} /> {via.length ? 'Add another stop' : 'Add a stop'}</button>
                : <p className="mt-2 text-xs text-white/50">Up to {MAX_STOPS} stops. Add more along the way after planning.</p>}
            </div>

            <div>
              <Label hint="A place or an area such as “Konkan”">Destination</Label>
              <div className="flex gap-2">
                <input className={`${darkInput} flex-1`} list="planner-places" value={prefs.destText} onChange={(e) => set({ destText: e.target.value })} placeholder="e.g. Lonavala" aria-label="Destination" autoComplete="off" />
                <button type="button" onClick={() => set({ startText: prefs.destText, destText: prefs.startText, via: [...via].reverse() })} className="btn shrink-0 !border !border-white/10 !bg-night !text-white hover:!bg-white/5" title="Swap start and destination"><ArrowUpDown size={15} /> Swap</button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs text-white/50">Try:</span>
                {DEST_EXAMPLES.map((d) => <Chip key={d} on={prefs.destText === d} onClick={() => set({ destText: d })}>{d}</Chip>)}
              </div>
              {prefs.destText.trim() && !destOk && <p className="mt-1.5 flex items-center gap-1.5 text-xs text-white/70"><TriangleAlert size={13} className="text-warn" /> Not in the prototype’s place list yet.</p>}
              {destOk?.kind === 'area' && <p className="mt-1.5 text-xs text-white/60">“{prefs.destText}” is an area — the planner will choose destinations along the {destOk.label}.</p>}
            </div>

            <div>
              <Label hint="suggested after planning — add the ones you like">Spots along the way</Label>
              <div className="flex flex-wrap gap-2">
                {SPOT_TYPES.map((t) => <Chip key={t.id} on={(prefs.spotTypes ?? []).includes(t.id)} onClick={() => set({ spotTypes: toggle<SpotType>(prefs.spotTypes ?? [], t.id) })}>{t.label}</Chip>)}
              </div>
              <div className="mt-3">
                <Seg<DetourId> label="How far off the road" value={prefs.detour ?? 'short'} onChange={(v) => set({ detour: v })} options={DETOURS.map((d) => ({ id: d.id, label: d.label, hint: `${d.hint} · straight line` }))} />
              </div>
            </div>
          </>
        )}

        <div>
          <Label hint={tripLocked ? 'Circular rides always end where they start' : 'Distance limits below apply to the whole ride'}>Trip type</Label>
          <div className="flex gap-2">
            <Chip on={prefs.tripType === 'oneway'} disabled={tripLocked} onClick={() => set({ tripType: 'oneway' })}>One-way</Chip>
            <Chip on={prefs.tripType === 'round'} disabled={tripLocked} onClick={() => set({ tripType: 'round' })}>Round trip</Chip>
          </div>
        </div>
      </Section>

      <Section n={2} title="How far and how long?" summary={sum.when} open={!!open[2]} onToggle={() => toggleSec(2)}>
        {prefs.destMode === 'specific' ? (
          <div>
            <Label hint="worked out from your route">Ride distance</Label>
            <p className="rounded-xl border border-dashed border-white/15 bg-night px-3.5 py-2.5 text-sm text-white/85">
              {routeDist
                ? <>{routeDist.estimate ? '≈' : ''}<strong className="text-white">{routeDist.km} km</strong> {prefs.tripType === 'round' ? 'there and back' : 'one way'} · ~{Math.floor(routeDist.minutes / 60)}h {String(routeDist.minutes % 60).padStart(2, '0')}m engine time, no traffic{routeDist.estimate ? ' · part estimated' : ' · road distance'} <span className="text-white/50">(changes as you add stops)</span></>
                : 'Set a recognised start and destination to see the distance.'}
            </p>
            <p className="mt-1.5 text-xs text-white/50">With a destination, the route sets the distance; the planner may add a few scenic stops on the way.</p>
          </div>
        ) : (
        <div>
          <Label hint={prefs.tripType === 'round' || prefs.destMode === 'loop' ? 'total distance, out and back' : 'one-way distance'}>Ride distance</Label>
          <div className="flex flex-wrap gap-2">
            {DISTANCES.map((d) => <Chip key={d.id} on={prefs.distance === d.id} onClick={() => set({ distance: d.id })}>{d.label}</Chip>)}
          </div>
          {prefs.distance === 'custom' && (
            <label className="mt-3 flex items-center gap-2 text-sm text-white/80">About
              <input type="number" min={10} max={2000} step={10} className={`${darkInput} !w-28`} value={prefs.customKm} onChange={(e) => set({ customKm: Number(e.target.value) })} aria-label="Custom distance in kilometres" /> km
            </label>
          )}
        </div>
        )}
        <div>
          <Label>Ride duration</Label>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map((d) => <Chip key={d.id} on={prefs.duration === d.id} onClick={() => set({ duration: d.id })}>{d.label}</Chip>)}
          </div>
          {prefs.duration === 'custom' && (
            <label className="mt-3 flex items-center gap-2 text-sm text-white/80">
              <input type="number" min={1} max={14} className={`${darkInput} !w-24`} value={prefs.customDays} onChange={(e) => set({ customDays: Number(e.target.value) })} aria-label="Custom duration in days" /> day(s)
            </label>
          )}
        </div>
      </Section>

      <Section n={3} title="What do you want from the ride?" summary={sum.style} open={!!open[3]} onToggle={() => toggleSec(3)}>
        <div>
          <Label hint="choose as many as you like">Riding preferences</Label>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((i) => <Chip key={i.id} on={prefs.interests.includes(i.id)} onClick={() => set({ interests: toggle<InterestId>(prefs.interests, i.id) })}>{i.label}</Chip>)}
          </div>
        </div>
        <div>
          <Label hint="preferences, not guarantees">Road preferences</Label>
          <div className="flex flex-wrap gap-2">
            {ROAD_PREFS.map((r) => <Chip key={r.id} on={prefs.roads.includes(r.id)} onClick={() => set({ roads: toggle<RoadPrefId>(prefs.roads, r.id) })}>{r.label}</Chip>)}
          </div>
          <p className="mt-2 text-xs text-white/50">The prototype has no live traffic, toll or road-surface data. These choices steer the planner’s road-type scoring; they don’t promise smooth roads or light traffic on the day.</p>
        </div>
      </Section>

      <Section n={4} title="About you and your bike" summary={sum.rider} open={!!open[4]} onToggle={() => toggleSec(4)}>
        <div>
          <Label hint="shapes daily riding hours and difficulty warnings">Riding experience</Label>
          <Seg label="Riding experience" value={prefs.experience} onChange={(v) => set({ experience: v })} options={EXPERIENCE.map((e) => ({ id: e.id, label: e.label, hint: e.hint }))} />
        </div>
        <div>
          <Label hint="tailors terrain and fuel-range advice">Motorcycle</Label>
          <select className={darkInput} value={bikeValue} onChange={(e) => pickBike(e.target.value)} aria-label="Motorcycle">
            {garage.length > 0 && (
              <optgroup label="My garage">
                {garage.map(({ g, bike }) => <option key={g.id} value={`g:${g.id}`}>{bike!.brand} {bike!.model}{g.nickname ? ` (${g.nickname})` : ''}</option>)}
              </optgroup>
            )}
            <optgroup label="Choose a category">
              {BIKE_CLASSES.map((b) => <option key={b.id} value={`c:${b.id}`}>{b.label}</option>)}
            </optgroup>
          </select>
          {picked && <p className="mt-1.5 text-xs text-white/55">From your garage — treated as a {bikeClassLabel(prefs.bikeClass).toLowerCase()} for terrain and range advice. <Link to="/profile?tab=garage" className="text-accent-2 hover:underline">Manage garage</Link></p>}
        </div>
        <div>
          <Label>Who’s riding?</Label>
          <div className="flex flex-wrap gap-2">
            {GROUPS.map((g) => <Chip key={g.id} on={prefs.group === g.id} onClick={() => set({ group: g.id })}>{g.label}</Chip>)}
          </div>
          {prefs.group === 'organized' && (
            <p className="mt-2 rounded-lg border border-white/10 bg-night px-3 py-2 text-xs text-white/70">
              Organized rides are booked in Book Rides. <Link to="/book-rides" className="font-semibold text-accent-2 hover:underline">Browse {tours} available rides →</Link> You can still plan your own route here — matching tours show up next to your results.
            </p>
          )}
        </div>
      </Section>

      {(prefs.must.length > 0 || prefs.breakfast) && (
        <div>
          <Label hint="added with Refine — tap to remove">Active refinements</Label>
          <div className="flex flex-wrap gap-2">
            {prefs.must.map((t) => <Chip key={t} on onClick={() => set({ must: prefs.must.filter((x) => x !== t) })}>Must include: {interestLabel(t).toLowerCase()} ✕</Chip>)}
            {prefs.breakfast && <Chip on onClick={() => set({ breakfast: false })}>Breakfast stop ✕</Chip>}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button className="btn btn-primary !h-12 !px-7 !text-[15px] shadow-lg shadow-accent/20" disabled={busy}>
          <Sparkles size={17} /> {busy ? 'Planning…' : 'Generate My Ride'}
        </button>
        <p className="text-xs text-white/55">Rule-based prototype planner · no account data leaves this device</p>
      </div>
    </form>
  )
}
