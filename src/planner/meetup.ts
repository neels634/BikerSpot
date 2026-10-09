// Meet-in-the-Middle: riders start in different places and need one meetup spot, with a timed departure for each rider.
// Pure and deterministic (same sample-data/estimate basis as engine.ts). Disruptions are SIMULATED events the rider triggers;
// in production they would come from live weather and road-closure feeds, and the same replan() would consume them.
import { destById, destinations } from '../data/destinations.ts'
import { BIKE_CLASSES, EXPERIENCE, PLANNER_EXCLUDED, RUGGED_PLACES, bikeClassLabel, interestLabel, traitsOf } from './catalog.ts'
import { fmtClock, minutesOf } from './engine.ts'
import { hoursLabel } from './format.ts'
import { leg, resolvePlace } from './geo.ts'
import type { BikeClass, Experience, InterestId, Leg } from './types.ts'

export interface MeetRider { id: string; name: string; startText: string; bikeClass: BikeClass; experience: Experience }

export interface MeetInput {
  riders: MeetRider[]
  wants: InterestId[]
  meetTime: string // HH:MM
  avoidGhat: boolean
  excluded: string[] // place ids ruled out (e.g. a closed spot)
  readyAt: Record<string, number> // rider id -> earliest minute-of-day they can leave (set by a "running late" event)
}

export interface RiderLeg {
  rider: MeetRider
  startId: string
  leg: Leg
  depart: number // minute of day
  arrive: number
  notes: { level: 'info' | 'caution'; text: string }[]
}

export interface SpotOption {
  destId: string
  score: number
  legs: RiderLeg[]
  longestH: number
  shortestH: number
  spreadH: number
  fit: InterestId[] // wanted traits this place has
  meet: number // minute of day everyone arrives
}

export type MeetOutcome = { ok: true; options: SpotOption[]; notes: string[] } | { ok: false; message: string }

export type MeetEvent =
  | { type: 'late'; riderId: string; minutes: number }
  | { type: 'closure' }
  | { type: 'rain' }

export interface Proposal { id: string; label: string; detail: string[]; input: MeetInput; option: SpotOption }

export const STAY_MIN = 45
const MAX_RIDERS = 5
export const MAX_MEET_RIDERS = MAX_RIDERS

const roundMin = (h: number) => Math.round((h * 60) / 5) * 5
const rangeOf = (c: BikeClass) => Math.round((BIKE_CLASSES.find((b) => b.id === c)?.rangeKm ?? 250) * 0.7)
const capOf = (e: Experience) => EXPERIENCE.find((x) => x.id === e)?.ridingCapHours ?? 5.5
const unsuitable = new Set(['matheran', ...RUGGED_PLACES, ...PLANNER_EXCLUDED])

interface Ctx { input: MeetInput; starts: string[]; meet: number }

function evalSpot(spotId: string, ctx: Ctx, strict: boolean): SpotOption | null {
  const { input, starts, meet } = ctx
  const legs: RiderLeg[] = []
  let penalty = 0
  for (let i = 0; i < input.riders.length; i++) {
    const r = input.riders[i]
    const l = leg(starts[i], spotId)
    const ride = roundMin(l.hours)
    const depart = meet - ride
    const ready = input.readyAt[r.id]
    if (ready !== undefined && depart < ready) return null // can't make it in time
    if (strict && l.hours > capOf(r.experience) * 1.6) return null
    const notes: RiderLeg['notes'] = []
    if (l.hours > capOf(r.experience)) { penalty += 3; notes.push({ level: 'caution', text: `~${hoursLabel(l.hours)} of riding is long for a ${r.experience} rider — expect to need a break on the way.` }) }
    if (l.km > rangeOf(r.bikeClass)) { penalty += 1.5; notes.push({ level: 'caution', text: `~${l.km} km is beyond a comfortable ${bikeClassLabel(r.bikeClass).toLowerCase()} range (~${rangeOf(r.bikeClass)} km) — plan a fuel top-up on the way.` }) }
    else notes.push({ level: 'info', text: 'Fill up before you leave; the ride is within a comfortable range.' })
    if (l.road === 'Ghat road') {
      if (input.avoidGhat) penalty += 6
      if (r.experience === 'beginner' && l.hours > 2) { penalty += 1.5; notes.push({ level: 'caution', text: 'Mostly ghat road for a beginner — leave early and keep a relaxed pace.' }) }
    }
    if (depart < 5 * 60) notes.push({ level: 'caution', text: 'Very early start — consider a later meet time.' })
    legs.push({ rider: r, startId: starts[i], leg: l, depart, arrive: meet, notes })
  }
  const hrs = legs.map((x) => x.leg.hours)
  const longestH = Math.max(...hrs)
  const shortestH = Math.min(...hrs)
  const spreadH = longestH - shortestH
  const mean = hrs.reduce((a, b) => a + b, 0) / hrs.length
  const traits = traitsOf(spotId)
  const fit = input.wants.filter((w) => traits.includes(w))
  // Riders who asked for curvy/mountain roads get a small bonus for each leg that runs on ghat road.
  const roadFit = input.wants.some((w) => w === 'curvy' || w === 'mountain') ? 0.7 * legs.filter((x) => x.leg.road === 'Ghat road').length : 0
  const score = -(1.0 * longestH + 0.6 * spreadH + 0.2 * mean) + 1.4 * Math.min(fit.length, 3) + roadFit - penalty
  return { destId: spotId, score, legs, longestH, shortestH, spreadH, fit, meet }
}

export function planMeetup(input: MeetInput): MeetOutcome {
  if (input.riders.length < 2) return { ok: false, message: 'Add at least two riders to find a meetup spot.' }
  const starts: string[] = []
  for (const r of input.riders) {
    const p = resolvePlace(r.startText)
    if (!p) return { ok: false, message: `${r.name || 'A rider'}’s start “${r.startText.trim() || '—'}” isn’t in the prototype’s place list yet. Pick one of the suggested places.` }
    starts.push(p.kind === 'place' ? p.dest.id : p.candidates[0])
  }
  if (new Set(starts).size === 1) return { ok: false, message: 'Everyone starts in the same place, so you don’t need a meetup spot — use Plan a ride instead.' }
  const ctx: Ctx = { input, starts, meet: minutesOf(input.meetTime) }
  const pool = destinations.filter((d) => !starts.includes(d.id) && !input.excluded.includes(d.id) && !unsuitable.has(d.id))
  const notes: string[] = []
  let opts = pool.map((d) => evalSpot(d.id, ctx, true)).filter((x): x is SpotOption => !!x)
  if (opts.length === 0) {
    opts = pool.map((d) => evalSpot(d.id, ctx, false)).filter((x): x is SpotOption => !!x)
    if (opts.length) notes.push('No spot suits every rider’s comfortable riding time, so the closest options are shown.')
  }
  if (opts.length === 0) return { ok: false, message: 'No spot works with those start times. Try a later meet time or fewer constraints.' }
  opts.sort((a, b) => b.score - a.score)
  return { ok: true, options: opts.slice(0, 3), notes }
}

/** Re-times the same spot for a new meet time (used when the whole group shifts). */
export function optionFor(input: MeetInput, spotId: string): SpotOption | null {
  const starts: string[] = []
  for (const r of input.riders) {
    const p = resolvePlace(r.startText)
    if (!p) return null
    starts.push(p.kind === 'place' ? p.dest.id : p.candidates[0])
  }
  return evalSpot(spotId, { input, starts, meet: minutesOf(input.meetTime) }, false)
}

export const spotName = (id: string) => destById(id)?.name ?? id

export function explain(o: SpotOption): string[] {
  const far = o.legs.reduce((a, b) => (b.leg.hours > a.leg.hours ? b : a))
  const near = o.legs.reduce((a, b) => (b.leg.hours < a.leg.hours ? b : a))
  const out = [`Longest ride is ${far.rider.name}’s at ~${hoursLabel(far.leg.hours)}; shortest is ${near.rider.name}’s at ~${hoursLabel(near.leg.hours)} (a ${hoursLabel(o.spreadH)} spread).`]
  if (o.fit.length) out.push(`${spotName(o.destId)} matches what you wanted: ${o.fit.map((f) => interestLabel(f).toLowerCase()).join(', ')}.`)
  else out.push('This spot is chosen for fairness; none of your wanted features are tagged here.')
  return out
}

export function describeChange(before: SpotOption, after: SpotOption): string[] {
  const out: string[] = []
  out.push(before.destId === after.destId ? `Meetup spot stays ${spotName(after.destId)}.` : `Meetup spot: ${spotName(before.destId)} → ${spotName(after.destId)}.`)
  if (before.meet !== after.meet) out.push(`Meet time: ${fmtClock(before.meet)} → ${fmtClock(after.meet)}.`)
  for (const a of after.legs) {
    const b = before.legs.find((x) => x.rider.id === a.rider.id)
    if (!b) continue
    const parts: string[] = []
    if (b.depart !== a.depart) parts.push(`leaves ${fmtClock(b.depart)} → ${fmtClock(a.depart)}`)
    if (b.leg.to !== a.leg.to || roundMin(b.leg.hours) !== roundMin(a.leg.hours)) parts.push(`ride ~${hoursLabel(b.leg.hours)} → ~${hoursLabel(a.leg.hours)}`)
    if (b.leg.road !== a.leg.road) parts.push(`${b.leg.road.toLowerCase()} → ${a.leg.road.toLowerCase()}`)
    if (parts.length) out.push(`${a.rider.name}: ${parts.join(', ')}.`)
  }
  return out
}

const uid = () => Math.random().toString(36).slice(2, 8)

/** Turns a (simulated) disruption into up to two proposals. Nothing changes until the lead rider approves one. */
export function replan(input: MeetInput, current: SpotOption, ev: MeetEvent): { proposals: Proposal[]; reason: string } {
  const mk = (label: string, inp: MeetInput, option: SpotOption, extra: string[] = []): Proposal => ({ id: uid(), label, input: inp, option, detail: [...extra, ...describeChange(current, option)] })
  if (ev.type === 'late') {
    const idx = input.riders.findIndex((r) => r.id === ev.riderId)
    const rider = input.riders[idx]
    const ready = current.legs[idx].depart + ev.minutes
    const reason = `${rider.name} can’t leave until ${fmtClock(ready)} (${ev.minutes} min late).`
    const proposals: Proposal[] = []
    const moved: MeetInput = { ...input, readyAt: { ...input.readyAt, [rider.id]: ready } }
    const m = planMeetup(moved)
    if (m.ok) {
      const best = m.options.find((o) => o.destId !== current.destId) ?? m.options[0]
      proposals.push(mk(`Keep ${fmtClock(current.meet)} — move the spot to ${spotName(best.destId)}`, moved, best, [`A closer spot lets ${rider.name} arrive on time without delaying anyone else.`]))
    }
    const shifted: MeetInput = { ...input, meetTime: fmtHHMM(current.meet + ev.minutes), readyAt: { ...input.readyAt, [rider.id]: ready } }
    const same = optionFor(shifted, current.destId)
    if (same) proposals.push(mk(`Keep ${spotName(current.destId)} — everyone leaves ${ev.minutes} min later`, shifted, same, ['Simplest change: the spot stays, the meet time slides.']))
    return { proposals, reason }
  }
  if (ev.type === 'closure') {
    const excluded = [...input.excluded, current.destId]
    const next: MeetInput = { ...input, excluded }
    const out = planMeetup(next)
    const reason = `Simulated: ${spotName(current.destId)} becomes unavailable (closure or crowding).`
    return { proposals: out.ok ? out.options.slice(0, 2).map((o, i) => mk(i === 0 ? `Move to ${spotName(o.destId)}` : `Or ${spotName(o.destId)}`, next, o)) : [], reason }
  }
  const next: MeetInput = { ...input, avoidGhat: true }
  const out = planMeetup(next)
  const reason = 'Simulated: heavy rain is forecast on ghat sections, so the planner avoids ghat-class roads where it can.'
  const label = (o: SpotOption, i: number) =>
    i > 0 ? `Or ${spotName(o.destId)}` : o.destId === current.destId && !o.legs.some((l) => l.leg.road === 'Ghat road') ? `Keep ${spotName(o.destId)} — none of the routes use ghat roads` : `Re-plan around ghat roads → ${spotName(o.destId)}`
  return { proposals: out.ok ? out.options.slice(0, 2).map((o, i) => mk(label(o, i), next, o)) : [], reason }
}

const fmtHHMM = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`

export function meetupText(o: SpotOption, title = 'Meetup plan'): string {
  const lines = [`📍 ${title}: ${spotName(o.destId)} at ${fmtClock(o.meet)} (stay ~${STAY_MIN} min)`]
  for (const l of o.legs) lines.push(`• ${l.rider.name}: ${destById(l.startId)?.name} → leave ${fmtClock(l.depart)}, ~${l.leg.km} km, ~${hoursLabel(l.leg.hours)}`)
  lines.push('Planned with the BikerSpot AI Ride Planner (prototype estimates — check roads, weather and fuel before you ride).')
  return lines.join('\n')
}
