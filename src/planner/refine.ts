// Natural-language refinement for the prototype planner: keyword rules map an instruction onto preference changes,
// then the engine regenerates. A real AI provider would interpret free text instead (see provider.ts), but would still
// have to express its answer as preference changes / a validated plan, so the UI contract stays the same.
import type { InterestId, RidePrefs, RoadPrefId } from './types.ts'

export interface RefineOutcome {
  prefs: RidePrefs
  applied: string[] // what changed, in plain language
  matched: boolean
}

const add = <T,>(list: T[], ...items: T[]) => [...list, ...items.filter((i) => !list.includes(i))]
const drop = <T,>(list: T[], ...items: T[]) => list.filter((i) => !items.includes(i))

interface Ctx { currentKm: number | null; wantsStop: boolean }
interface Rule {
  test: RegExp
  apply: (p: RidePrefs, ctx: Ctx) => { prefs: RidePrefs; note: string }
}

const trait = (t: InterestId, label: string, mustWhenStop = true): Rule['apply'] => (p, c) => ({
  prefs: { ...p, interests: add(p.interests, t), must: mustWhenStop && c.wantsStop ? add(p.must, t) : p.must },
  note: c.wantsStop && mustWhenStop ? `Looking for a route that includes ${label}` : `Weighting ${label} higher`,
})
const road = (r: RoadPrefId) => r

const RULES: Rule[] = [
  { test: /(scenic|viewpoint|vista)/, apply: (p) => ({ prefs: { ...p, interests: add(p.interests, 'scenic', 'photo') }, note: 'Weighting scenic viewpoints and photo spots higher' }) },
  { test: /(avoid|no|without|skip|off).{0,12}(highway|expressway)/, apply: (p) => ({ prefs: { ...p, roads: add(p.roads, road('no-highways')), interests: drop(p.interests, 'highways') }, note: 'Avoiding highway-class roads' }) },
  { test: /(avoid|no|without|skip).{0,12}toll/, apply: (p) => ({ prefs: { ...p, roads: add(p.roads, road('no-tolls')) }, note: 'Avoiding toll-prone highway roads (tolls themselves are not in the prototype data)' }) },
  {
    test: /(shorter|less distance|reduce.{0,10}distance|cut (it )?down|fewer km)/,
    apply: (p, c) => {
      const km = Math.max(20, Math.round(((c.currentKm ?? 150) * 0.75) / 5) * 5)
      return { prefs: { ...p, distance: 'custom', customKm: km }, note: `Targeting about ${km} km (≈25% shorter)` }
    },
  },
  {
    test: /(longer|more distance|extend|add (some )?km)/,
    apply: (p, c) => {
      const km = Math.round(((c.currentKm ?? 150) * 1.25) / 5) * 5
      return { prefs: { ...p, distance: 'custom', customKm: km }, note: `Targeting about ${km} km (≈25% longer)` }
    },
  },
  { test: /breakfast/, apply: (p) => ({ prefs: { ...p, breakfast: true, interests: add(p.interests, 'cafe') }, note: 'Adding a breakfast stop and favouring places with cafes' }) },
  { test: /(food|cafe|coffee|lunch|chai|eat|restaurant)/, apply: (p) => ({ prefs: { ...p, interests: add(p.interests, 'cafe') }, note: 'Favouring places with cafes and food stops' }) },
  { test: /(wind|curv|twist|hairpin|bend|ghat)/, apply: (p) => ({ prefs: { ...p, interests: add(p.interests, 'curvy', 'mountain') }, note: 'Favouring ghat-class, winding roads' }) },
  { test: /waterfall/, apply: trait('waterfall', 'a waterfall') },
  { test: /\blake/, apply: trait('lake', 'a lake') },
  { test: /sunrise/, apply: trait('sunrise', 'a sunrise viewpoint') },
  { test: /sunset/, apply: trait('sunset', 'a sunset viewpoint') },
  { test: /(fort|histor|heritage)/, apply: trait('history', 'a historical stop') },
  { test: /(forest|jungle|woods)/, apply: trait('forest', 'forest roads') },
  { test: /(coast|beach|\bsea\b)/, apply: trait('coastal', 'the coast') },
  { test: /(hidden|offbeat|off-beat|gem|secret)/, apply: trait('hidden', 'a hidden gem', false) },
  { test: /(photo|picture|instagram)/, apply: trait('photo', 'photography locations', false) },
  {
    test: /(avoid|no|without|skip).{0,14}(difficult|rough|rugged|terrain|off-?road|technical)|\beasier\b/,
    apply: (p) => ({ prefs: { ...p, roads: add(drop(p.roads, road('adventure')), road('no-difficult')), interests: drop(p.interests, 'offroad') }, note: 'Avoiding rugged or off-road places' }),
  },
  { test: /(beginner|novice|new rider|first (long )?ride|new to riding)/, apply: (p) => ({ prefs: { ...p, experience: 'beginner', roads: add(p.roads, road('no-difficult')) }, note: 'Setting the experience level to Beginner (shorter riding days, gentler roads)' }) },
  { test: /(less traffic|low traffic|quiet|peaceful|empty road)/, apply: (p) => ({ prefs: { ...p, roads: add(p.roads, road('low-traffic')) }, note: 'Preferring quieter roads (live traffic is not available)' }) },
  { test: /smooth/, apply: (p) => ({ prefs: { ...p, roads: add(p.roads, road('smooth')) }, note: 'Preferring smoother road classes (surface quality is not in the prototype data)' }) },
]

export function refinePrefs(prefs: RidePrefs, text: string, currentKm: number | null): RefineOutcome {
  const t = text.toLowerCase()
  const ctx: Ctx = { currentKm, wantsStop: /\b(add|include|stop|visit|with)\b/.test(t) }
  let next = prefs
  const applied: string[] = []
  for (const r of RULES) {
    if (!r.test.test(t)) continue
    const out = r.apply(next, ctx)
    next = out.prefs
    applied.push(out.note)
  }
  return { prefs: next, applied, matched: applied.length > 0 }
}
