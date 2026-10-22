// Prototype route-generation engine: deterministic, rule-based, and fully offline.
// It is NOT an AI model. It scores places and legs from the app's sample dataset against the rider's preferences
// and returns up to three alternatives. See provider.ts for how a real AI service would plug in around it.
import { destById, destinations } from '../data/destinations.ts'
import { BIKE_CLASSES, DISTANCES, DURATIONS, EXPERIENCE, FUEL_TOWNS, PLACE_NOTES, PLANNER_EXCLUDED, RUGGED_PLACES, bikeClassLabel, interestLabel, traitsOf } from './catalog.ts'
import { bearing, curatedRouteBetween, leg, resolvePlace } from './geo.ts'
import type {
  DayPlan, Difficulty, GenerateResult, InterestId, Leg, Plan, PlanPoint, PlanSummary, RideStyle, RidePrefs, RoadClass, Service, StopTiming, Warning,
} from './types.ts'

const uid = () => Math.random().toString(36).slice(2, 10)
const DAY2_START = 8 * 60
const STYLES: RideStyle[] = ['scenic', 'balanced', 'fastest']

/* ---------- preference helpers ---------- */

export function effectiveDistance(p: RidePrefs): { min: number; max: number } {
  if (p.distance === 'custom') {
    const n = Math.min(2000, Math.max(10, Number(p.customKm) || 100))
    return { min: Math.round(n * 0.8), max: Math.round(n * 1.2) }
  }
  const b = DISTANCES.find((d) => d.id === p.distance) ?? DISTANCES[2]
  return { min: b.min, max: b.max }
}

export function timeBudget(p: RidePrefs): { days: number; hours: number | null } {
  if (p.duration === 'custom') {
    const d = Math.min(14, Math.max(1, Math.round(Number(p.customDays) || 1)))
    return { days: d, hours: d === 1 ? 12 : null }
  }
  const d = DURATIONS.find((x) => x.id === p.duration) ?? DURATIONS[2]
  return { days: d.days, hours: d.days === 1 ? d.hours : null }
}

export const ridingCap = (p: RidePrefs) => EXPERIENCE.find((e) => e.id === p.experience)?.ridingCapHours ?? 5.5
export const safeRangeKm = (p: RidePrefs) => Math.round((BIKE_CLASSES.find((b) => b.id === p.bikeClass)?.rangeKm ?? 250) * 0.7)
const isClosed = (p: RidePrefs) => p.destMode === 'loop' || p.tripType === 'round'

/** Greedy split of legs into riding days. A leg is never split; a day starts when the next leg would break the cap. */
function splitDays(legs: Leg[], cap: number): number[] {
  const startsNewDay: number[] = []
  let ride = 0
  legs.forEach((l, i) => {
    if (ride > 0 && ride + l.hours > cap * 1.15) { startsNewDay.push(i); ride = 0 }
    ride += l.hours
  })
  return startsNewDay
}

/* ---------- place scoring ---------- */

const matches = (destId: string, interests: InterestId[]) => traitsOf(destId).filter((t) => interests.includes(t))

function placeFit(destId: string, p: RidePrefs): number {
  const interests = p.interests.length ? p.interests : (['scenic'] as InterestId[])
  const traits = traitsOf(destId)
  let s = matches(destId, interests).length
  const rugged = traits.includes('offroad') || RUGGED_PLACES.has(destId)
  if (rugged) {
    if (p.roads.includes('no-difficult')) s -= 3
    if (p.roads.includes('smooth')) s -= 1
    if (p.roads.includes('adventure')) s += 0.8
    if (p.experience === 'beginner') s -= 2
    if (['sport', 'cruiser', 'commuter', 'touring', 'naked'].includes(p.bikeClass)) s -= 2.5
    else s += 0.3
  }
  return s
}

const dwellFor = (destId: string, kind: PlanPoint['kind']): number => {
  if (kind === 'start' || kind === 'end') return 0
  const t = traitsOf(destId)
  let m = kind === 'destination' ? 60 : 30
  if (t.includes('photo')) m += 15
  if (t.includes('history')) m += 30
  return m
}

function whyFor(destId: string, p: RidePrefs, kind: PlanPoint['kind']): string[] {
  const hit = matches(destId, p.interests).map(interestLabel)
  const out = [...hit]
  if (kind === 'destination' && p.destMode === 'specific') out.unshift('Your chosen destination')
  if (!out.length) out.push(kind === 'destination' ? 'Fits your distance range' : 'On the way')
  return out
}

/* ---------- route scoring ---------- */

interface Raw {
  seq: string[]
  legs: Leg[]
  km: number
  rideH: number
  dwellMin: number
  interest: number
  road: number
  penalty: number
  daysNeeded: number
}

function roadScore(legs: Leg[], p: RidePrefs): number {
  const km = legs.reduce((a, l) => a + l.km, 0) || 1
  const share = (r: RoadClass) => legs.filter((l) => l.road === r).reduce((a, l) => a + l.km, 0) / km
  const ghat = share('Ghat road')
  const hwy = share('Highway')
  const coast = share('Coastal road')
  const state = share('State road')
  let s = 0
  if (p.interests.includes('curvy') || p.interests.includes('mountain')) s += ghat * 3
  if (p.interests.includes('coastal')) s += coast * 3
  if (p.interests.includes('highways')) s += hwy * 2
  if (p.roads.includes('no-highways')) s -= hwy * 6
  if (p.roads.includes('no-tolls')) s -= hwy * 3
  if (p.roads.includes('low-traffic')) s -= hwy * 2.5
  if (p.roads.includes('smooth')) s += (hwy + state) * 0.5 - ghat * 0.5
  if (p.roads.includes('adventure')) s += ghat
  return s
}

const RANK: Record<Difficulty, number> = { Easy: 0, Moderate: 1, Challenging: 2 }

function difficultyOf(seq: string[], legs: Leg[], maxDayRideH: number): Difficulty {
  const km = legs.reduce((a, l) => a + l.km, 0) || 1
  const ghat = legs.filter((l) => l.road === 'Ghat road').reduce((a, l) => a + l.km, 0) / km
  const rugged = seq.some((id) => RUGGED_PLACES.has(id) || traitsOf(id).includes('offroad'))
  const hardCurated = legs.some((l) => curatedRouteBetween(l.from, l.to)?.difficulty === 'Challenging')
  const s = 0.9 * ghat + (rugged ? 1.3 : 0) + (maxDayRideH > 6 ? 0.5 : 0) + (maxDayRideH > 8 ? 0.4 : 0) + (hardCurated ? 0.5 : 0)
  return s < 0.7 ? 'Easy' : s < 1.5 ? 'Moderate' : 'Challenging'
}

const allowedRank = (p: RidePrefs) => {
  const base = p.experience === 'beginner' ? 0 : p.experience === 'intermediate' ? 1 : 2
  return p.roads.includes('no-difficult') ? Math.min(base, 1) : base
}

interface Tier { kmLow: number; kmHigh: number; capMult: number; timeMult: number; extraDays: number }
const TIERS: Tier[] = [
  { kmLow: 0.9, kmHigh: 1.08, capMult: 1.15, timeMult: 1.05, extraDays: 0 },
  { kmLow: 0.7, kmHigh: 1.3, capMult: 1.4, timeMult: 1.35, extraDays: 1 },
]

interface Meta {
  /** indices in `seq` that are pass-through waypoints (a U-turn there is penalised). */
  passThrough: number[]
  /** places that count as "visited" for interest scoring. */
  visited: string[]
}

function evaluate(seq: string[], meta: Meta, p: RidePrefs, tier: Tier | null): Raw | null {
  const legs = seq.slice(0, -1).map((a, i) => leg(a, seq[i + 1]))
  const km = legs.reduce((a, l) => a + l.km, 0)
  const rideH = legs.reduce((a, l) => a + l.hours, 0)
  const dwellMin = meta.visited.reduce((a, id, i) => a + dwellFor(id, i === meta.visited.length - 1 && p.destMode !== 'loop' ? 'destination' : 'waypoint'), 0)
  const cap = ridingCap(p)
  const dist = effectiveDistance(p)
  const budget = timeBudget(p)
  const split = splitDays(legs, cap)
  const daysNeeded = split.length + 1
  if (tier) {
    if (dist.min > 0 && km < dist.min * tier.kmLow) return null
    if (km > dist.max * tier.kmHigh) return null
    const svc = rideH > 3.5 ? 50 : 10
    if (budget.hours !== null) {
      if (rideH > cap * tier.capMult) return null
      if (rideH + (dwellMin + svc) / 60 > budget.hours * tier.timeMult) return null
    } else if (daysNeeded > budget.days + tier.extraDays) return null
  }
  const interest = meta.visited.reduce((a, id) => a + placeFit(id, p), 0)
  let penalty = 0
  for (const i of meta.passThrough) {
    const a = destById(seq[i - 1])
    const b = destById(seq[i])
    const c = destById(seq[i + 1])
    if (!a || !b || !c) continue
    const d = Math.abs(bearing(a, b) - bearing(b, c))
    const turn = Math.min(d, 360 - d)
    if (p.destMode === 'loop') { if (turn > 150) penalty += 8 }
    else if (turn > 130) penalty += 9
    else if (turn > 100) penalty += 3
  }
  const diff = difficultyOf(seq, legs, daysNeeded === 1 ? rideH : rideH / daysNeeded)
  const over = RANK[diff] - allowedRank(p)
  if (over > 0) penalty += over * 3.5
  return { seq, legs, km, rideH, dwellMin, interest, road: roadScore(legs, p), penalty, daysNeeded }
}

const WEIGHTS: Record<RideStyle, { interest: number; road: number; time: number; fit: number; days: number; target: number }> = {
  scenic: { interest: 2.2, road: 1.6, time: 0.05, fit: 0.9, days: 1.2, target: 0.85 },
  balanced: { interest: 1.3, road: 1.0, time: 0.3, fit: 1.2, days: 1.2, target: 0.6 },
  fastest: { interest: 0.4, road: 0.3, time: 1.1, fit: 0.5, days: 0, target: 0.3 },
}

function styleScore(r: Raw, style: RideStyle, p: RidePrefs): number {
  const w = WEIGHTS[style]
  const dist = effectiveDistance(p)
  const span = Math.max(dist.max - dist.min, 20)
  const target = dist.min + span * w.target
  const budget = timeBudget(p)
  const dayGap = budget.hours === null ? Math.abs(r.daysNeeded - budget.days) : 0
  return w.interest * r.interest + w.road * r.road - w.time * (r.rideH + r.dwellMin / 60) - w.fit * (Math.abs(r.km - target) / span) * 2 - w.days * dayGap - r.penalty
}

/* ---------- candidate search ---------- */

function search(start: string, endFixed: string | null, p: RidePrefs, tier: Tier): Raw[] {
  const closed = isClosed(p)
  const dist = effectiveDistance(p)
  const budget = timeBudget(p)
  const loop = p.destMode === 'loop'
  const out: Raw[] = []
  const radius = closed ? (dist.max * tier.kmHigh) / 2 + 20 : dist.max * tier.kmHigh
  let pool = destinations.filter((d) => d.id !== start && d.id !== endFixed && !PLANNER_EXCLUDED.has(d.id) && leg(start, d.id).km <= radius)
  if (endFixed) {
    const direct = leg(start, endFixed).km
    pool = pool.filter((d) => leg(start, d.id).km + leg(d.id, endFixed).km - direct <= Math.max(45, direct * 0.8))
  }
  pool = pool.sort((a, b) => placeFit(b.id, p) - placeFit(a.id, p) || leg(start, a.id).km - leg(start, b.id).km).slice(0, endFixed ? 10 : 12)

  const stopCap = budget.hours === null ? 4 : budget.hours <= 4 ? 1 : budget.hours <= 7 ? 2 : 3
  const maxWp = endFixed ? stopCap : Math.min(stopCap + 1, 4)
  const minPrefix = endFixed ? 0 : loop ? 2 : p.destMode === 'open' ? 2 : 1
  const kmCeil = dist.max * tier.kmHigh

  const emit = (prefix: string[]) => {
    let seq: string[]
    let meta: Meta
    if (endFixed) {
      seq = [start, ...prefix, endFixed]
      if (closed) seq.push(start)
      meta = { passThrough: prefix.map((_, i) => i + 1), visited: [...prefix, endFixed] }
    } else if (loop) {
      seq = [start, ...prefix, start]
      meta = { passThrough: prefix.map((_, i) => i + 1), visited: [...prefix] }
    } else {
      seq = [start, ...prefix]
      if (closed) seq.push(start)
      meta = { passThrough: prefix.slice(0, -1).map((_, i) => i + 1), visited: [...prefix] }
    }
    const r = evaluate(seq, meta, p, tier)
    if (r) out.push(r)
  }

  const dfs = (prefix: string[], km: number) => {
    if (out.length > 8000) return
    if (prefix.length >= minPrefix && (prefix.length > 0 || endFixed)) emit(prefix)
    if (prefix.length >= maxWp) return
    const last = prefix.length ? prefix[prefix.length - 1] : start
    for (const w of pool) {
      if (prefix.includes(w.id)) continue
      // With a fixed destination every waypoint must bring the rider closer to it (no zig-zagging).
      if (endFixed && leg(w.id, endFixed).km >= leg(last, endFixed).km - 5) continue
      const nk = km + leg(last, w.id).km
      let lower = nk
      if (endFixed) lower += leg(w.id, endFixed).km + (closed ? leg(endFixed, start).km : 0)
      else if (closed) lower += leg(w.id, start).km
      if (lower > kmCeil) continue
      dfs([...prefix, w.id], nk)
    }
  }
  dfs([], 0)
  return out
}

/* ---------- public: generate ---------- */

const sigOf = (r: Raw) => [...r.seq.slice(1)].sort().join('|')

const FLAVOR: [InterestId, string][] = [
  ['waterfall', 'Waterfall Trail'], ['coastal', 'Coastal Cruise'], ['lake', 'Lakeside Ride'], ['history', 'Heritage Trail'],
  ['forest', 'Forest Run'], ['mountain', 'Ghat Run'], ['curvy', 'Twisties Run'], ['scenic', 'Scenic Escape'],
]

function nameFor(r: Raw, p: RidePrefs, style: RideStyle): string {
  const visited = r.seq.slice(1).filter((id) => id !== r.seq[0])
  const tally = new Map<InterestId, number>()
  for (const id of visited) for (const t of traitsOf(id)) if (p.interests.length === 0 || p.interests.includes(t) || t === 'scenic') tally.set(t, (tally.get(t) ?? 0) + (p.interests.includes(t) ? 2 : 1))
  const flavor = FLAVOR.map(([t, label]) => ({ label, n: tally.get(t) ?? 0 })).sort((a, b) => b.n - a.n)[0]
  const label = flavor && flavor.n > 0 ? flavor.label : 'Road Trip'
  const start = destById(r.seq[0])?.name ?? 'Start'
  const end = destById(visited[visited.length - 1])?.name ?? start
  const base = p.destMode === 'loop' ? `${start} ${label.replace(/ (Run|Trail|Ride|Cruise|Escape)$/, '')} Loop` : p.destMode === 'open' ? `${label} from ${start}` : `${end} ${label}`
  return style === 'scenic' ? base : `${base} · ${style === 'fastest' ? 'Direct' : 'Balanced'}`
}

function toPlan(r: Raw, p: RidePrefs, style: RideStyle): Plan {
  const closed = isClosed(p)
  const loop = p.destMode === 'loop'
  const inner = r.seq.slice(1, closed ? -1 : undefined)
  const points: PlanPoint[] = [{ id: uid(), destId: r.seq[0], kind: 'start', optional: false, dwellMin: 0, why: ['Starting point'] }]
  inner.forEach((id, i) => {
    const isLast = i === inner.length - 1
    const kind: PlanPoint['kind'] = !loop && isLast ? 'destination' : 'waypoint'
    points.push({ id: uid(), destId: id, kind, optional: kind === 'waypoint', dwellMin: dwellFor(id, kind), why: whyFor(id, p, kind) })
  })
  if (closed) points.push({ id: uid(), destId: r.seq[0], kind: 'end', optional: false, dwellMin: 0, why: ['Back at the start'] })
  return { id: uid(), name: nameFor(r, p, style), style, points, dismissed: [], departure: '07:00' }
}

const routeKm = (seq: string[]) => seq.slice(0, -1).reduce((a, id, i) => a + leg(id, seq[i + 1]).km, 0)

export function generatePlans(p: RidePrefs): GenerateResult {
  const notes: string[] = []
  const startR = resolvePlace(p.startText)
  if (!startR) {
    return { ok: false, code: 'unresolved-start', message: `“${p.startText.trim() || 'Start'}” isn't in the prototype's place list yet. Pick one of the suggested places — a live geocoder will replace this list.`, suggestions: ['Pune', 'Mumbai', 'Nashik', 'Kolhapur'] }
  }
  if (startR.kind === 'area') notes.push(`“${p.startText}” is an area — the ride starts from ${destById(startR.candidates[0])?.name}.`)
  const start = startR.kind === 'place' ? startR.dest.id : startR.candidates[0]

  let ends: (string | null)[] = [null]
  if (p.destMode === 'specific') {
    const dR = resolvePlace(p.destText)
    if (!dR) return { ok: false, code: 'unresolved-destination', message: `“${p.destText.trim() || 'Destination'}” isn't in the prototype's place list yet. Try a place such as Lonavala, Mahabaleshwar or the Konkan coast.`, suggestions: ['Lonavala', 'Mahabaleshwar', 'Konkan'] }
    ends = dR.kind === 'place' ? [dR.dest.id] : dR.candidates.filter((c) => c !== start)
    if (dR.kind === 'area') notes.push(`“${p.destText}” is an area, so the planner chose destinations along the ${dR.label}.`)
    if (ends.length === 1 && ends[0] === start) return { ok: false, code: 'no-route', message: 'Your start and destination are the same place. Choose “Circular ride” for a loop, or pick a different destination.' }
  }

  // The rider's own stops (specific destination only), ridden through in their order and never dropped.
  const viaIds: string[] = []
  if (p.destMode === 'specific') {
    for (const text of (p.via ?? []).map((v) => v.trim()).filter(Boolean)) {
      const r = resolvePlace(text)
      if (r?.kind !== 'place') {
        return { ok: false, code: 'unresolved-stop', message: r?.kind === 'area' ? `“${text}” is an area. Pick one place in it as a stop, such as ${destById(r.candidates[0])?.name}.` : `The stop “${text}” isn't in the prototype's place list yet. Pick a suggestion as you type, or remove the stop.` }
      }
      if (r.dest.id !== start && !ends.includes(r.dest.id) && !viaIds.includes(r.dest.id)) viaIds.push(r.dest.id)
    }
  }

  // With a specific destination the route decides the distance, so the distance picker doesn't apply: search between
  // the direct ride and 1.5× it (custom distance n gives 0.8n–1.2n).
  if (p.destMode === 'specific') {
    const direct = Math.min(...ends.map((e) => (e ? routeKm([start, ...viaIds, e]) : Infinity))) * (isClosed(p) ? 2 : 1)
    if (Number.isFinite(direct)) p = { ...p, distance: 'custom', customKm: Math.round(direct * 1.25) }
  }

  if (viaIds.length) {
    const last = viaIds[viaIds.length - 1]
    const end = [...ends].filter((e): e is string => !!e).sort((a, b) => leg(last, a).km - leg(last, b).km)[0]
    const seq = [start, ...viaIds, end, ...(isClosed(p) ? [start] : [])]
    const r = evaluate(seq, { passThrough: viaIds.map((_, i) => i + 1), visited: [...viaIds, end] }, p, null)!
    const plan = toPlan(r, p, 'balanced')
    plan.name = `${destById(start)?.name} to ${destById(end)?.name} via ${viaIds.map((id) => destById(id)?.name).join(', ')}`
    for (const pt of plan.points) if (viaIds.includes(pt.destId) && pt.kind === 'waypoint') { pt.mine = true; pt.why = ['Your stop', ...pt.why.filter((w) => w !== 'Your stop')] }
    plan.departure = recommendDeparture(plan, p)
    const bad = validatePlan(plan)
    if (bad.length) return { ok: false, code: 'unavailable', message: `Generated plan failed validation: ${bad[0]}` }
    notes.push('Your stops are ridden in the order you gave them. Add spots along the way below, or change the stops in the itinerary.')
    return { ok: true, plans: [plan], notes }
  }

  let cands: Raw[] = []
  let relaxed = false
  for (let t = 0; t < TIERS.length && cands.length === 0; t++) {
    for (const e of ends) cands.push(...search(start, e, p, TIERS[t]))
    if (t > 0 && cands.length) relaxed = true
  }
  if (cands.length === 0 && p.destMode === 'specific') {
    // An explicitly chosen destination always gets a plan, with a prominent warning from summarize().
    for (const e of ends) {
      if (!e) continue
      const seq = isClosed(p) ? [start, e, start] : [start, e]
      const r = evaluate(seq, { passThrough: [], visited: [e] }, p, null)
      if (r) cands.push(r)
    }
    relaxed = true
  }
  if (cands.length === 0) {
    return { ok: false, code: 'no-route', message: 'No route in the prototype dataset fits that combination of distance, duration and experience level. Try a wider distance range, more time, or a different start.' }
  }
  if (p.must?.length) {
    const ok = cands.filter((c) => p.must.every((t) => c.seq.slice(1).some((id) => traitsOf(id).includes(t))))
    if (ok.length) cands = ok
    else notes.push(`No route within your limits could include ${p.must.map(interestLabel).join(' and ').toLowerCase()}, so it was weighted instead of guaranteed.`)
  }
  if (relaxed) notes.push('Your distance, time and experience settings could not all be met, so the closest options are shown.')

  const used = new Set<string>()
  const picked = new Map<RideStyle, Plan>()
  // Fastest and scenic claim their best routes first so "Fastest" really is the quickest option; balanced takes the best of what remains.
  for (const style of ['fastest', 'scenic', 'balanced'] as RideStyle[]) {
    const ranked = cands.map((c) => ({ c, s: styleScore(c, style, p) })).sort((a, b) => b.s - a.s)
    const pick = ranked.find((x) => !used.has(sigOf(x.c)))
    if (!pick) continue
    used.add(sigOf(pick.c))
    picked.set(style, toPlan(pick.c, p, style))
  }
  const plans = STYLES.map((st) => picked.get(st)).filter((x): x is Plan => !!x)
  for (const plan of plans) plan.departure = recommendDeparture(plan, p)
  const bad = plans.flatMap((pl) => validatePlan(pl))
  if (bad.length) return { ok: false, code: 'unavailable', message: `Generated plan failed validation: ${bad[0]}` }
  if (plans.length < 3) notes.push(plans.length === 1 ? 'Only one distinct route fits these settings.' : 'Only two distinct routes fit these settings.')
  return { ok: true, plans, notes }
}

/** Anything a model (or this engine) returns must pass this before it reaches the UI. */
export function validatePlan(plan: Plan): string[] {
  const bad: string[] = []
  if (plan.points.length < 2) bad.push('route needs at least two points')
  if (plan.points[0]?.kind !== 'start') bad.push('route must begin with a start point')
  const ids = new Set<string>()
  for (const pt of plan.points) {
    if (!destById(pt.destId)) bad.push(`unknown place “${pt.destId}”`)
    if (ids.has(pt.id)) bad.push('duplicate point id')
    ids.add(pt.id)
  }
  if (bad.length === 0) {
    for (let i = 0; i < plan.points.length - 1; i++) {
      const l = leg(plan.points[i].destId, plan.points[i + 1].destId)
      if (!Number.isFinite(l.km) || !Number.isFinite(l.hours)) bad.push('non-finite leg')
    }
  }
  return bad
}

/* ---------- summarize ---------- */

export const minutesOf = (t: string) => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
export const fmtClock = (min: number) => {
  const h = Math.floor(min / 60) % 24
  const m = Math.round(min % 60)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

export function recommendDeparture(plan: Plan, p: RidePrefs): string {
  const s = summarize({ ...plan, departure: '07:00' }, p)
  const ghat = s.roadMix.find((r) => r.road === 'Ghat road')?.pct ?? 0
  if (p.interests.includes('sunrise')) return '05:00'
  if (s.totalHours > 7 || ghat > 30) return '06:00'
  if (s.totalHours <= 3.5) return '08:00'
  return '07:00'
}

function computeTimings(points: PlanPoint[], legs: Leg[], extra: Map<string, number>, departure: string, startNewDay: number[]): { timings: StopTiming[]; days: DayPlan[] } {
  const timings: StopTiming[] = []
  const days: DayPlan[] = []
  let day = 1
  let t = minutesOf(departure)
  let cur: DayPlan = { day: 1, pointIds: [points[0].id], km: 0, rideHours: 0 }
  timings.push({ pointId: points[0].id, day: 1, arrive: t, depart: t + (extra.get(points[0].id) ?? 0) })
  t = timings[0].depart
  for (let i = 0; i < legs.length; i++) {
    if (startNewDay.includes(i)) {
      cur.overnightAt = points[i].destId
      days.push(cur)
      day += 1
      t = DAY2_START
      cur = { day, pointIds: [points[i].id], km: 0, rideHours: 0 }
      timings.push({ pointId: points[i].id, day, arrive: t, depart: t })
    }
    const pt = points[i + 1]
    t += Math.round((legs[i].hours * 60) / 5) * 5
    cur.km += legs[i].km
    cur.rideHours += legs[i].hours
    const dwell = pt.dwellMin + (extra.get(pt.id) ?? 0)
    timings.push({ pointId: pt.id, day, arrive: t, depart: t + dwell })
    cur.pointIds.push(pt.id)
    t += dwell
  }
  days.push(cur)
  return { timings, days }
}

function deriveServices(plan: Plan, legs: Leg[], p: RidePrefs, timings: StopTiming[]): Service[] {
  const out: Service[] = []
  const pts = plan.points
  const safe = safeRangeKm(p)
  // Fuel: start full, then top up in known fuel towns before the safe range runs out.
  out.push({ key: `fuel:${pts[0].id}`, pointId: pts[0].id, kind: 'fuel', minutes: 0, note: 'Fill up before you leave so you start with a full tank.' })
  let since = 0
  for (let i = 0; i < legs.length; i++) {
    since += legs[i].km
    const pt = pts[i + 1]
    if (pt.kind === 'end') continue
    const next = legs[i + 1]?.km ?? 0
    if (FUEL_TOWNS.has(pt.destId) && (since >= safe * 0.45 || since + next > safe)) {
      out.push({ key: `fuel:${pt.id}`, pointId: pt.id, kind: 'fuel', minutes: 10, note: `${destById(pt.destId)?.name} is a larger town, so fuel is usually available. Confirm a station on a live map before relying on it.` })
      since = 0
    }
  }
  // Food: one meal stop per day near lunch, a breakfast stop if asked, and cafe-trait places for cafe lovers.
  const byDay = new Map<number, StopTiming[]>()
  for (const t of timings) byDay.set(t.day, [...(byDay.get(t.day) ?? []), t])
  const idx = new Map(pts.map((x, i) => [x.id, i]))
  const eligible = (t: StopTiming) => { const i = idx.get(t.pointId) ?? 0; return i > 0 && pts[i].kind !== 'end' }
  const venue = 'The prototype has no venue data — pick a well-reviewed place when you arrive.'
  if (p.breakfast) {
    const first = timings.filter(eligible).find((t) => t.day === 1 && t.arrive <= 10.5 * 60) ?? timings.find(eligible)
    if (first) out.push({ key: `food:${first.pointId}`, pointId: first.pointId, kind: 'food', minutes: 35, note: `Breakfast stop in ${destById(pts[idx.get(first.pointId)!].destId)?.name}. ${venue}` })
  }
  for (const [, ts] of byDay) {
    const lunch = ts.filter(eligible).filter((t) => t.arrive >= 11 * 60 && t.arrive <= 15 * 60).sort((a, b) => Math.abs(a.arrive - 13 * 60) - Math.abs(b.arrive - 13 * 60))[0]
    if (lunch && !out.some((s) => s.key === `food:${lunch.pointId}`)) {
      const d = destById(pts[idx.get(lunch.pointId)!].destId)?.name
      out.push({ key: `food:${lunch.pointId}`, pointId: lunch.pointId, kind: 'food', minutes: 45, note: `Lunch break around ${d}. ${venue}` })
    }
  }
  if (p.interests.includes('cafe')) {
    const cafe = pts.find((x, i) => i > 0 && x.kind !== 'end' && traitsOf(x.destId).includes('cafe') && !out.some((s) => s.key === `food:${x.id}`))
    if (cafe) out.push({ key: `food:${cafe.id}`, pointId: cafe.id, kind: 'food', minutes: 40, note: `Cafe stop in ${destById(cafe.destId)?.name} — the place is tagged for cafes and food. ${venue}` })
  }
  return out.filter((s) => !plan.dismissed.includes(s.key))
}

export function summarize(plan: Plan, p: RidePrefs): PlanSummary {
  const pts = plan.points
  const legs = pts.slice(0, -1).map((a, i) => leg(a.destId, pts[i + 1].destId))
  const km = legs.reduce((a, l) => a + l.km, 0)
  const rideHours = legs.reduce((a, l) => a + l.hours, 0)
  const cap = ridingCap(p)
  const split = splitDays(legs, cap)
  let { timings, days } = computeTimings(pts, legs, new Map(), plan.departure, split)
  const services = deriveServices(plan, legs, p, timings)
  const extra = new Map<string, number>()
  for (const s of services) extra.set(s.pointId, (extra.get(s.pointId) ?? 0) + s.minutes)
  ;({ timings, days } = computeTimings(pts, legs, extra, plan.departure, split))
  const dwellMin = pts.reduce((a, x) => a + x.dwellMin, 0) + services.reduce((a, s) => a + s.minutes, 0)

  const roadMix = (['Ghat road', 'State road', 'Highway', 'Coastal road'] as RoadClass[])
    .map((road) => { const k = legs.filter((l) => l.road === road).reduce((a, l) => a + l.km, 0); return { road, km: k, pct: km ? Math.round((k / km) * 100) : 0 } })
    .filter((r) => r.km > 0)
  const maxDayH = Math.max(...days.map((d) => d.rideHours))
  const difficulty = difficultyOf(pts.map((x) => x.destId), legs, maxDayH)
  const bases = new Set(legs.map((l) => l.basis))
  const distanceBasis: PlanSummary['distanceBasis'] = bases.size === 1 ? [...bases][0] : bases.size === 0 ? 'routed' : 'mixed'

  // Longest stretch between fuel opportunities (start counts; the final leg counts to the end).
  let gap = 0
  let since = 0
  const fuelAt = new Set(services.filter((s) => s.kind === 'fuel').map((s) => s.pointId))
  legs.forEach((l, i) => { since += l.km; gap = Math.max(gap, since); if (fuelAt.has(pts[i + 1].id)) since = 0 })

  const warnings: Warning[] = []
  const dist = effectiveDistance(p)
  if (km > dist.max * 1.1 || (dist.min > 0 && km < dist.min * 0.85)) {
    warnings.push({ level: 'caution', text: `This route is about ${km} km, outside your selected range (${p.distance === 'custom' ? `~${p.customKm} km` : DISTANCES.find((d) => d.id === p.distance)?.label}).` })
  }
  const budget = timeBudget(p)
  if (days.length > budget.days && budget.hours === null) warnings.push({ level: 'caution', text: `At a comfortable pace this needs about ${days.length} riding days — more than the ${budget.days} you chose.` })
  if (budget.hours !== null && days.length > 1) warnings.push({ level: 'caution', text: `This is more than one day of riding at your experience level (about ${days.length} days). Consider an overnight halt or a closer destination.` })
  if (budget.hours !== null && days.length === 1 && rideHours + dwellMin / 60 > budget.hours * 1.1) warnings.push({ level: 'caution', text: `Estimated total time (~${(rideHours + dwellMin / 60).toFixed(1)} h with stops) exceeds your chosen duration.` })
  if (RANK[difficulty] > allowedRank(p)) {
    warnings.push({ level: 'caution', text: `Rated ${difficulty} by the prototype's rules — tougher than the ${EXPERIENCE.find((e) => e.id === p.experience)?.label.toLowerCase()} level you selected. Consider removing optional stops or choosing a shorter ride.` })
  }
  for (const x of pts) {
    if ((RUGGED_PLACES.has(x.destId) || traitsOf(x.destId).includes('offroad')) && !['adventure', 'offroad'].includes(p.bikeClass)) {
      warnings.push({ level: 'caution', text: `${destById(x.destId)?.name} has rugged or unpaved sections that a ${bikeClassLabel(p.bikeClass).toLowerCase()} may handle poorly${x.optional ? ' — it is optional, so you can remove it' : ''}.` })
    }
    const note = PLACE_NOTES[x.destId]
    if (note && x.kind !== 'start' && x.kind !== 'end' && !(RUGGED_PLACES.has(x.destId))) warnings.push({ level: 'info', text: `${destById(x.destId)?.name}: ${note}` })
  }
  if (gap > safeRangeKm(p)) warnings.push({ level: 'caution', text: `The longest stretch between planned fuel points is about ${gap} km. A ${bikeClassLabel(p.bikeClass).toLowerCase()} is assumed to manage ~${safeRangeKm(p)} km comfortably — carry extra range or add a fuel stop.` })
  const lastDay = days[days.length - 1]
  const finish = timings.filter((t) => t.day === lastDay.day).reduce((a, t) => Math.max(a, t.arrive), 0)
  if (finish > 18.5 * 60) warnings.push({ level: 'caution', text: `Estimated arrival is after ~${fmtClock(18.5 * 60)}. Dusk times vary by season — consider leaving earlier, especially on ghat roads.` })
  if (p.group === 'group' || p.group === 'friends') warnings.push({ level: 'info', text: 'Riding with others: agree regroup points at the optional stops and keep a staggered formation on ghats.' })
  if (legs.some((l) => l.basis === 'estimate')) warnings.push({ level: 'info', text: 'Some distances and times are prototype estimates (straight-line × road factor), not road routing.' })
  const restricted = legs.filter((l) => l.restricted)
  if (restricted.length) warnings.push({ level: 'caution', text: `Road routing for ${restricted.map((l) => `${destById(l.from)?.name} → ${destById(l.to)?.name}`).join(', ')} could not avoid a road closed to two-wheelers (e.g. the Mumbai–Pune Expressway). Plan that leg on the old highway manually.` })
  if (legs.some((l) => l.basis === 'routed')) warnings.push({ level: 'info', text: 'Distances come from OpenStreetMap road routing; times are engine drive times with no traffic and no stops (stops are added separately). No live traffic, weather or road-closure data — check conditions before you ride.' })

  return { legs, km, rideHours, dwellHours: dwellMin / 60, totalHours: rideHours + dwellMin / 60, days, timings, services, difficulty, roadMix, warnings, distanceBasis, longestFuelGapKm: gap }
}

/* ---------- itinerary editing ---------- */

export const canRemove = (plan: Plan, p: RidePrefs, pointId: string) => {
  const pt = plan.points.find((x) => x.id === pointId)
  if (!pt || !pt.optional) return false
  const wp = plan.points.filter((x) => x.kind === 'waypoint').length
  return !(p.destMode === 'loop' && wp <= 2)
}
export const removePoint = (plan: Plan, p: RidePrefs, pointId: string): Plan => (canRemove(plan, p, pointId) ? { ...plan, points: plan.points.filter((x) => x.id !== pointId), dismissed: plan.dismissed.filter((k) => !k.endsWith(`:${pointId}`)) } : plan)

export function canMove(plan: Plan, pointId: string, dir: -1 | 1) {
  const i = plan.points.findIndex((x) => x.id === pointId)
  const n = plan.points[i + dir]
  return i > 0 && plan.points[i].kind === 'waypoint' && !!n && n.kind === 'waypoint'
}
export function movePoint(plan: Plan, pointId: string, dir: -1 | 1): Plan {
  if (!canMove(plan, pointId, dir)) return plan
  const pts = [...plan.points]
  const i = pts.findIndex((x) => x.id === pointId)
  ;[pts[i], pts[i + dir]] = [pts[i + dir], pts[i]]
  return { ...plan, points: pts }
}

/** Places that could be added as a stop, cheapest detour first. */
export function candidateStops(plan: Plan): { destId: string; detourKm: number }[] {
  const used = new Set(plan.points.map((x) => x.destId))
  return destinations
    .filter((d) => !used.has(d.id) && !PLANNER_EXCLUDED.has(d.id))
    .map((d) => ({ destId: d.id, ...bestInsert(plan, d.id) }))
    .map((x) => ({ destId: x.destId, detourKm: x.added }))
    .sort((a, b) => a.detourKm - b.detourKm)
    .slice(0, 12)
}

function bestInsert(plan: Plan, destId: string) {
  let best = { index: plan.points.length - 1, added: Infinity }
  for (let i = 1; i < plan.points.length; i++) {
    const a = plan.points[i - 1].destId
    const b = plan.points[i].destId
    const added = leg(a, destId).km + leg(destId, b).km - leg(a, b).km
    if (added < best.added) best = { index: i, added }
  }
  return best
}

export function addStop(plan: Plan, p: RidePrefs, destId: string): Plan {
  if (!destById(destId) || plan.points.some((x) => x.destId === destId)) return plan
  const { index } = bestInsert(plan, destId)
  const pt: PlanPoint = { id: uid(), destId, kind: 'waypoint', optional: true, dwellMin: dwellFor(destId, 'waypoint'), why: [...matches(destId, p.interests).map(interestLabel), 'Added by you'] }
  const pts = [...plan.points]
  pts.splice(index, 0, pt)
  return { ...plan, points: pts }
}

