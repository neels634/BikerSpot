// Meet-in-the-Middle: friends start in different places; the planner finds a fair meetup spot, times each rider's
// departure, and re-plans (with lead-rider approval) when a simulated disruption hits.
import { useMemo, useState } from 'react'
import { Check, CloudRain, Clock, Copy, Loader2, MapPinOff, Plus, ShieldCheck, Sparkles, TimerReset, TriangleAlert, Users2, X } from 'lucide-react'
import { destinations } from '../../data/destinations.ts'
import { useStore } from '../../store.ts'
import { BIKE_CLASSES, EXPERIENCE, INTERESTS, bikeClassLabel } from '../catalog.ts'
import { fmtClock } from '../engine.ts'
import { hoursLabel } from '../format.ts'
import { resolvePlace } from '../geo.ts'
import { MAX_MEET_RIDERS, STAY_MIN, explain, meetupText, planMeetup, replan, spotName, type MeetEvent, type MeetInput, type MeetRider, type Proposal, type SpotOption } from '../meetup.ts'
import { defaultPrefs } from '../store.ts'
import type { Experience, InterestId, RidePrefs } from '../types.ts'
import { Chip, Label, ProtoBadge, darkInput } from './kit.tsx'
import { MeetupMap, RIDER_COLORS } from './MeetupMap.tsx'
import { PostModal } from './PostModal.tsx'

const WANTS: InterestId[] = ['scenic', 'cafe', 'waterfall', 'curvy', 'mountain', 'lake', 'history', 'sunset', 'photo', 'coastal']
const uid = () => Math.random().toString(36).slice(2, 7)
const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v])

function demoRiders(): MeetRider[] {
  const s = useStore.getState()
  const mine = defaultPrefs()
  const home = resolvePlace(s.profile.location)
  return [
    { id: uid(), name: s.profile.displayName.split(' ')[0] || 'You', startText: home?.kind === 'place' ? home.dest.name : 'Pune', bikeClass: mine.bikeClass, experience: mine.experience },
    { id: uid(), name: 'Aarav', startText: 'Mumbai', bikeClass: 'cruiser', experience: 'experienced' },
    { id: uid(), name: 'Meera', startText: 'Nashik', bikeClass: 'naked', experience: 'intermediate' },
  ]
}

interface Active { input: MeetInput; options: SpotOption[]; idx: number }
interface Pending { event: string; reason: string; proposals: Proposal[]; ms: number; previewId: string }

export function Meetup({ onPlanFromSpot }: { onPlanFromSpot: (patch: Partial<RidePrefs>) => void }) {
  const s = useStore()
  const [riders, setRiders] = useState<MeetRider[]>(demoRiders)
  const [wants, setWants] = useState<InterestId[]>(['scenic', 'waterfall', 'curvy'])
  const [meetTime, setMeetTime] = useState('11:00')
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState('')
  const [active, setActive] = useState<Active | null>(null)
  const [notes, setNotes] = useState<string[]>([])
  const [pending, setPending] = useState<Pending | null>(null)
  const [log, setLog] = useState<string[]>([])
  const [lateWho, setLateWho] = useState('')
  const [lateMin, setLateMin] = useState(40)
  const [postOpen, setPostOpen] = useState(false)

  const option = active ? active.options[active.idx] : null
  const preview = pending?.proposals.find((p) => p.id === pending.previewId) ?? null
  const shown = preview ? preview.option : option
  const lead = riders[0]

  const patchRider = (id: string, patch: Partial<MeetRider>) => setRiders((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const summary = useMemo(() => (option ? explain(option) : []), [option])

  async function find() {
    setStatus('loading')
    setPending(null)
    setLog([])
    await new Promise((r) => setTimeout(r, 900))
    const input: MeetInput = { riders, wants, meetTime, avoidGhat: false, excluded: [], readyAt: {} }
    const out = planMeetup(input)
    if (!out.ok) { setError(out.message); setStatus('error'); return }
    setActive({ input, options: out.options, idx: 0 })
    setNotes(out.notes)
    setLateWho(riders[Math.min(1, riders.length - 1)].id)
    setStatus('ready')
  }

  function trigger(ev: MeetEvent, label: string) {
    if (!active || !option) return
    const t0 = performance.now()
    const r = replan(active.input, option, ev)
    const ms = Math.max(1, Math.round(performance.now() - t0))
    setPending({ event: label, reason: r.reason, proposals: r.proposals, ms, previewId: r.proposals[0]?.id ?? '' })
  }

  function approve(p: Proposal) {
    if (!active || !pending) return
    setActive({ input: p.input, options: [p.option, ...active.options.filter((o) => o.destId !== p.option.destId)], idx: 0 })
    setLog((l) => [`${lead.name} approved “${p.label}” at ${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} — update sent to ${riders.length - 1} rider${riders.length === 2 ? '' : 's'} (simulated).`, ...l])
    setPending(null)
    s.say('Plan approved — group updated (simulated)')
  }

  const copy = (o: SpotOption) => navigator.clipboard?.writeText(meetupText(o)).then(() => s.say('Group message copied'), () => s.say('Couldn’t copy — select the text manually'))
  const planFrom = (o: SpotOption) => {
    const exp = ['beginner', 'intermediate', 'experienced', 'advanced'] as Experience[]
    const weakest = o.legs.reduce((a, b) => (exp.indexOf(b.rider.experience) < exp.indexOf(a.rider.experience) ? b : a)).rider.experience
    const shortRange = o.legs.reduce((a, b) => ((BIKE_CLASSES.find((x) => x.id === b.rider.bikeClass)?.rangeKm ?? 250) < (BIKE_CLASSES.find((x) => x.id === a.rider.bikeClass)?.rangeKm ?? 250) ? b : a)).rider.bikeClass
    onPlanFromSpot({ startText: spotName(o.destId), group: 'group', experience: weakest, bikeClass: shortRange, garageId: '', destMode: 'nearby', tripType: 'round', must: [], breakfast: false })
  }

  const unknown = riders.filter((r) => !resolvePlace(r.startText))

  return (
    <div className="space-y-4">
      <form className="space-y-4 rounded-2xl border border-white/10 bg-night-2 p-4 text-white sm:p-5" onSubmit={(e) => { e.preventDefault(); void find() }} aria-label="Meetup setup">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><Users2 size={18} className="text-accent-2" /> Meet in the middle</h2>
          <p className="mt-1 text-sm text-white/65">Riding with friends from different cities? Add everyone’s start and bike. BikerSpot picks a fair meetup spot, times each rider’s departure so you all arrive together, and re-plans if something changes.</p>
        </div>

        <div className="space-y-2.5">
          <Label hint={`up to ${MAX_MEET_RIDERS} riders · the first rider is the group lead`}>Riders</Label>
          {riders.map((r, i) => (
            <div key={r.id} className="grid gap-2 rounded-xl border border-white/10 bg-night p-3 sm:grid-cols-[1.2fr_1.4fr_1.2fr_1.2fr_auto]">
              <label className="flex items-center gap-2"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white" style={{ background: RIDER_COLORS[i % RIDER_COLORS.length] }}>{r.name.trim().charAt(0).toUpperCase() || '?'}</span>
                <input className={darkInput} value={r.name} onChange={(e) => patchRider(r.id, { name: e.target.value })} aria-label={`Rider ${i + 1} name`} maxLength={20} placeholder="Name" /></label>
              <input className={darkInput} list="meet-places" value={r.startText} onChange={(e) => patchRider(r.id, { startText: e.target.value })} aria-label={`${r.name || 'Rider'} starting from`} placeholder="Starts from…" autoComplete="off" />
              <select className={darkInput} value={r.bikeClass} onChange={(e) => patchRider(r.id, { bikeClass: e.target.value as MeetRider['bikeClass'] })} aria-label={`${r.name || 'Rider'} motorcycle`}>
                {BIKE_CLASSES.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
              </select>
              <select className={darkInput} value={r.experience} onChange={(e) => patchRider(r.id, { experience: e.target.value as Experience })} aria-label={`${r.name || 'Rider'} experience`}>
                {EXPERIENCE.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
              <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white disabled:opacity-25" disabled={riders.length <= 2} aria-label={`Remove ${r.name || 'rider'}`} onClick={() => setRiders(riders.filter((x) => x.id !== r.id))}><X size={16} /></button>
            </div>
          ))}
          <datalist id="meet-places">{destinations.map((d) => <option key={d.id} value={d.name} />)}</datalist>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn !border !border-white/10 !bg-night !text-white hover:!bg-white/5" disabled={riders.length >= MAX_MEET_RIDERS} onClick={() => setRiders([...riders, { id: uid(), name: `Rider ${riders.length + 1}`, startText: '', bikeClass: 'adventure', experience: 'intermediate' }])}><Plus size={15} /> Add rider</button>
            {unknown.length > 0 && <p className="flex items-center gap-1.5 text-xs text-white/65"><TriangleAlert size={13} className="text-warn" /> {unknown.map((u) => u.name || 'A rider').join(', ')}: start isn’t in the prototype’s place list yet.</p>}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <div>
            <Label hint="optional — nudges the choice of spot">What do you want at the spot or on the way?</Label>
            <div className="flex flex-wrap gap-2">{WANTS.map((w) => <Chip key={w} on={wants.includes(w)} onClick={() => setWants(toggle(wants, w))}>{INTERESTS.find((i) => i.id === w)?.label}</Chip>)}</div>
          </div>
          <div>
            <Label>Everyone arrives at</Label>
            <input type="time" className={`${darkInput} !w-36`} value={meetTime} onChange={(e) => e.target.value && setMeetTime(e.target.value)} aria-label="Meeting time" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-primary !h-12 !px-7 !text-[15px] shadow-lg shadow-accent/20" disabled={status === 'loading'}><Sparkles size={17} /> {status === 'loading' ? 'Finding a fair spot…' : 'Find our meetup spot'}</button>
          <p className="text-xs text-white/55">Rule-based prototype · fairness across rider times, bike range and experience</p>
        </div>
      </form>

      <div className="rounded-2xl bg-bg p-4 sm:p-5" aria-live="polite" aria-busy={status === 'loading'}>
        {status === 'idle' && (
          <div className="card px-5 py-9 text-center">
            <Users2 size={34} className="mx-auto mb-2 text-accent" strokeWidth={1.5} />
            <div className="text-lg font-extrabold">Your meetup plan will appear here</div>
            <p className="mx-auto mt-1 max-w-lg text-sm text-mute">The demo group (Pune, Mumbai, Nashik) is already filled in. Tap <strong>Find our meetup spot</strong>, then try a simulated disruption to watch the plan adapt.</p>
          </div>
        )}
        {status === 'loading' && (
          <div className="card px-6 py-12 text-center" role="status"><Loader2 size={30} className="mx-auto mb-3 animate-spin text-accent" /><div className="text-lg font-extrabold">Weighing fairness across riders…</div></div>
        )}
        {status === 'error' && (
          <div className="card grid place-items-center gap-2 px-6 py-12 text-center" role="alert"><TriangleAlert size={32} className="text-warn" /><div className="text-lg font-extrabold">We couldn’t find a spot yet</div><p className="max-w-md text-sm text-mute">{error}</p></div>
        )}

        {status === 'ready' && active && option && shown && (
          <div className="space-y-5">
            {notes.length > 0 && <ul className="rounded-xl border border-warn/40 bg-warn-soft px-3.5 py-2.5 text-sm text-warn-ink">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}

            <div className="card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="mb-1.5 flex flex-wrap gap-1.5"><span className="tag bg-accent-soft text-accent-ink">Meetup spot</span><ProtoBadge /></div>
                  <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{spotName(option.destId)}</h2>
                  <p className="mt-1 text-sm text-mute">Everyone arrives by <strong className="text-ink">{fmtClock(option.meet)}</strong> · plan to stay ~{STAY_MIN} min</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="btn btn-ghost" onClick={() => copy(option)}><Copy size={15} /> Copy for group chat</button>
                  <button className="btn btn-ghost" onClick={() => setPostOpen(true)}><Users2 size={15} /> Post to Community</button>
                  <button className="btn btn-primary" onClick={() => planFrom(option)}>Plan the ride from here →</button>
                </div>
              </div>
              <ul className="mt-3 space-y-1 text-sm text-mute">{summary.map((t) => <li key={t} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-good" /> {t}</li>)}</ul>
            </div>

            {active.options.length > 1 && (
              <div>
                <h3 className="mb-2 text-sm font-extrabold">Other good spots</h3>
                <div className={`grid grid-cols-[minmax(0,1fr)] gap-3 ${active.options.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`} role="radiogroup" aria-label="Meetup spot options">
                  {active.options.map((o, i) => (
                    <button key={o.destId} role="radio" aria-checked={i === active.idx} disabled={!!pending} onClick={() => setActive({ ...active, idx: i })} className={`card p-3 text-left transition-all disabled:opacity-60 ${i === active.idx ? 'border-accent ring-2 ring-accent/50' : 'hover:-translate-y-0.5 hover:shadow-md'}`}>
                      <div className="font-extrabold">{spotName(o.destId)}</div>
                      <div className="mt-0.5 text-xs text-mute">Longest ride ~{hoursLabel(o.longestH)} · spread {hoursLabel(o.spreadH)}</div>
                      <div className="mt-1.5 text-xs text-mute">{o.legs.map((l) => `${l.rider.name} ${hoursLabel(l.leg.hours)}`).join(' · ')}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {pending && (
              <section className="rounded-2xl border-2 border-accent bg-accent-wash p-4 sm:p-5" aria-label="Proposed change awaiting approval">
                <div className="mb-1 flex flex-wrap items-center gap-2"><span className="tag bg-accent text-white"><ShieldCheck size={11} /> Awaiting {lead.name}’s approval</span><span className="tag bg-surface-2 text-mute">Simulated: {pending.event}</span><span className="text-[11px] text-mute">re-planned in {pending.ms} ms</span></div>
                <p className="text-sm font-semibold">{pending.reason}</p>
                {pending.proposals.length === 0 ? (
                  <p className="mt-2 text-sm text-mute">No alternative satisfies everyone’s constraints. The current plan is unchanged — consider a later meet time.</p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {pending.proposals.map((p) => (
                      <div key={p.id} className={`rounded-xl border bg-surface p-3.5 ${p.id === pending.previewId ? 'border-accent ring-1 ring-accent/50' : 'border-line'}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button type="button" className="text-left font-extrabold hover:text-accent" onClick={() => setPending({ ...pending, previewId: p.id })} aria-pressed={p.id === pending.previewId}>{p.label}</button>
                          <div className="flex gap-2">
                            <button className="btn btn-primary !px-3.5 !py-1.5" onClick={() => approve(p)}><Check size={14} /> Approve &amp; update group</button>
                          </div>
                        </div>
                        <ul className="mt-2 space-y-0.5 text-xs text-mute">{p.detail.map((d) => <li key={d}>• {d}</li>)}</ul>
                        {p.id !== pending.previewId && <button type="button" className="mt-2 text-xs font-semibold text-accent hover:underline" onClick={() => setPending({ ...pending, previewId: p.id })}>Show on map</button>}
                      </div>
                    ))}
                  </div>
                )}
                <button className="mt-3 text-sm font-semibold text-mute hover:text-ink" onClick={() => setPending(null)}>Keep the current plan</button>
              </section>
            )}

            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
              <div className="card h-[360px] overflow-hidden sm:h-[440px] xl:sticky xl:top-20 xl:h-[520px] xl:self-start">
                <MeetupMap option={shown} ghost={preview ? option : null} />
              </div>
              <div className="space-y-3">
                {shown.legs.map((l, i) => (
                  <article key={l.rider.id} className="card p-3.5" style={{ borderLeft: `4px solid ${RIDER_COLORS[i % RIDER_COLORS.length]}` }}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-extrabold">{l.rider.name}{i === 0 && <span className="ml-2 tag bg-surface-2 text-mute">lead</span>}</h3>
                      <span className="text-xs text-mute">{bikeClassLabel(l.rider.bikeClass)} · {l.rider.experience}</span>
                    </div>
                    <div className="mt-1 text-sm text-mute">{spotName(l.startId)} → {spotName(shown.destId)} · ~{l.leg.km} km · ~{hoursLabel(l.leg.hours)} · {l.leg.road.toLowerCase()}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-surface-2 px-2.5 py-1 font-semibold"><Clock size={13} /> Leave {fmtClock(l.depart)}</span>
                      <span className="text-mute">→</span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-surface-2 px-2.5 py-1 font-semibold">Arrive {fmtClock(l.arrive)}</span>
                    </div>
                    <ul className="mt-2 space-y-1">{l.notes.map((n) => <li key={n.text} className={`flex gap-1.5 text-xs ${n.level === 'caution' ? 'text-warn-ink' : 'text-mute'}`}><TriangleAlert size={12} className={`mt-0.5 shrink-0 ${n.level === 'caution' ? '' : 'opacity-0'}`} /> {n.text}</li>)}</ul>
                  </article>
                ))}
                <p className="text-[11px] text-mute">Distances are road-routed between BikerSpot places; times exclude traffic. No live traffic, weather or closures.</p>
              </div>
            </div>

            <section className="card p-4 sm:p-5" aria-labelledby="disrupt-h">
              <div className="mb-1 flex flex-wrap items-center gap-2"><h3 id="disrupt-h" className="flex items-center gap-2 text-lg font-extrabold"><TimerReset size={18} className="text-accent" /> Simulate a disruption</h3><ProtoBadge /></div>
              <p className="mb-3 text-sm text-mute">Disruptions here are simulated to show how the plan adapts. In production this panel would be driven by live weather and road-closure data. Nothing changes until {lead.name} approves a proposal.</p>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface-2 p-2.5">
                  <label className="block"><span className="mb-1 block text-[11px] font-semibold text-mute">Who</span>
                    <select className="input !h-9 !w-auto !py-1 !text-sm" value={lateWho} onChange={(e) => setLateWho(e.target.value)} aria-label="Rider who is running late">{riders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
                  <label className="block"><span className="mb-1 block text-[11px] font-semibold text-mute">Late by</span>
                    <select className="input !h-9 !w-auto !py-1 !text-sm" value={lateMin} onChange={(e) => setLateMin(Number(e.target.value))} aria-label="Minutes late">{[20, 30, 40, 60, 90].map((m) => <option key={m} value={m}>{m} min</option>)}</select></label>
                  <button className="btn btn-ghost !h-9" disabled={!!pending} onClick={() => trigger({ type: 'late', riderId: lateWho, minutes: lateMin }, `${riders.find((r) => r.id === lateWho)?.name} running ${lateMin} min late`)}><Clock size={14} /> Running late</button>
                </div>
                <button className="btn btn-ghost !h-9" disabled={!!pending} onClick={() => trigger({ type: 'closure' }, `${spotName(option.destId)} unavailable`)}><MapPinOff size={14} /> Spot closed / crowded</button>
                <button className="btn btn-ghost !h-9" disabled={!!pending} onClick={() => trigger({ type: 'rain' }, 'heavy rain on ghat roads')}><CloudRain size={14} /> Heavy rain on ghats</button>
              </div>
              {log.length > 0 && (
                <ol className="mt-4 space-y-1.5 text-sm">{log.map((l) => <li key={l} className="flex gap-2 rounded-lg bg-surface-2 px-3 py-2"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-good" /> {l}</li>)}</ol>
              )}
            </section>
          </div>
        )}
      </div>

      {postOpen && option && <PostModal text={meetupText(option)} onClose={() => setPostOpen(false)} />}
    </div>
  )
}

