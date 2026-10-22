// Run with: npm test   (Node's built-in test runner; no extra dependencies)
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { destById } from '../data/destinations.ts'
import { traitsOf } from './catalog.ts'
import { addStop, candidateStops, canMove, canRemove, effectiveDistance, generatePlans, movePoint, removePoint, summarize, validatePlan } from './engine.ts'
import { nearestDest, resolvePlace } from './geo.ts'
import { refinePrefs } from './refine.ts'
import { prototypeProvider } from './provider.ts'
import type { GenerateResult, Plan, RidePrefs } from './types.ts'

const base: RidePrefs = {
  startText: 'Pune', destMode: 'specific', destText: 'Lonavala', tripType: 'round', distance: '100-200', customKm: 150, duration: 'full', customDays: 2,
  interests: ['scenic', 'curvy'], roads: ['mixed'], experience: 'intermediate', garageId: '', bikeClass: 'adventure', group: 'solo', breakfast: false, must: [], via: [], detour: 'short', spotTypes: ['viewpoint', 'water', 'fort', 'hill', 'nature', 'town'],
}
const ok = (r: GenerateResult) => { assert.equal(r.ok, true, r.ok ? '' : r.message); return (r as Extract<GenerateResult, { ok: true }>).plans }
const names = (p: Plan) => p.points.map((x) => destById(x.destId)!.name)

describe('place resolution', () => {
  it('matches dataset places, ignores state suffixes, and rejects unknown places', () => {
    assert.equal(resolvePlace('Pune, Maharashtra')?.kind, 'place')
    const sin = resolvePlace('sinhagad')
    assert.ok(sin && sin.kind === 'place' && sin.dest.id === 'sinhagad')
    assert.equal(resolvePlace('Konkan')?.kind, 'area')
    assert.equal(resolvePlace('Atlantis'), null)
    assert.equal(resolvePlace(''), null)
  })
  it('snaps coordinates to the nearest known place', () => {
    assert.equal(nearestDest(18.53, 73.85).dest.id, 'pune')
  })
})

describe('generatePlans', () => {
  it('plans a specific destination and every plan passes validation', () => {
    const plans = ok(generatePlans(base))
    assert.ok(plans.length >= 1)
    for (const p of plans) {
      assert.deepEqual(validatePlan(p), [])
      assert.equal(p.points[0].kind, 'start')
      assert.ok(names(p).includes('Lonavala'))
      assert.equal(p.points[p.points.length - 1].kind, 'end') // round trip returns to the start
    }
  })

  it('never presents two alternatives with the same stops', () => {
    const plans = ok(generatePlans({ ...base, destText: 'Mahabaleshwar', tripType: 'oneway' }))
    const sigs = plans.map((p) => names(p).slice(1).sort().join('|'))
    assert.equal(new Set(sigs).size, sigs.length)
  })

  it('"fastest" is never slower to ride than "scenic"', () => {
    const plans = ok(generatePlans({ ...base, destText: 'Mahabaleshwar', tripType: 'oneway' }))
    const by = (s: string) => plans.find((p) => p.style === s)
    if (by('fastest') && by('scenic')) assert.ok(summarize(by('fastest')!, { ...base, destText: 'Mahabaleshwar' }).rideHours <= summarize(by('scenic')!, { ...base, destText: 'Mahabaleshwar' }).rideHours)
  })

  it('respects the selected distance range for nearby rides (with the engine tolerance)', () => {
    const p: RidePrefs = { ...base, destMode: 'nearby', distance: '50-100', duration: 'half', tripType: 'oneway' }
    const { min, max } = effectiveDistance(p)
    for (const plan of ok(generatePlans(p))) {
      const km = summarize(plan, p).km
      assert.ok(km >= min * 0.9 && km <= max * 1.08, `${km} km outside ${min}-${max}`)
    }
  })

  it('builds a true circular ride with at least two waypoints that ends where it starts', () => {
    const p: RidePrefs = { ...base, destMode: 'loop', distance: 'custom', customKm: 150 }
    for (const plan of ok(generatePlans(p))) {
      assert.equal(plan.points[0].destId, plan.points[plan.points.length - 1].destId)
      assert.ok(plan.points.filter((x) => x.kind === 'waypoint').length >= 2)
      assert.ok(!plan.points.some((x) => x.kind === 'destination'))
    }
  })

  it('treats an area such as "Konkan" as a set of coast destinations', () => {
    const r = generatePlans({ ...base, destText: 'Konkan', distance: '300-500', duration: 'weekend', tripType: 'oneway' })
    const plans = ok(r)
    for (const p of plans) assert.ok(traitsOf(p.points[p.points.length - 1].destId).includes('coastal'))
  })

  it('returns typed errors instead of inventing places', () => {
    const a = generatePlans({ ...base, startText: 'Atlantis' })
    assert.equal(a.ok === false && a.code, 'unresolved-start')
    const b = generatePlans({ ...base, destText: 'Narnia' })
    assert.equal(b.ok === false && b.code, 'unresolved-destination')
    const c = generatePlans({ ...base, destText: 'Pune' })
    assert.equal(c.ok === false && c.code, 'no-route')
  })

  it('still plans an explicit far destination, and warns that it is outside the range', () => {
    const p: RidePrefs = { ...base, destText: 'Tadoba', tripType: 'oneway', distance: 'u50', duration: '2-3h' }
    const plans = ok(generatePlans(p))
    assert.ok(summarize(plans[0], p).warnings.some((w) => w.level === 'caution'))
  })

  it('honours "must" traits when a route can include them', () => {
    const p: RidePrefs = { ...base, destMode: 'nearby', tripType: 'round', must: ['waterfall'] }
    for (const plan of ok(generatePlans(p))) assert.ok(plan.points.some((x) => traitsOf(x.destId).includes('waterfall')))
  })

  it('warns a beginner on a bike unsuited to rugged places', () => {
    const p: RidePrefs = { ...base, destMode: 'specific', destText: 'Rajmachi', experience: 'beginner', bikeClass: 'sport', tripType: 'oneway' }
    const plan = ok(generatePlans(p))[0]
    assert.ok(summarize(plan, p).warnings.some((w) => /rugged/i.test(w.text)))
  })
})

describe('summarize', () => {
  const p: RidePrefs = { ...base, destMode: 'nearby', distance: '300-500', duration: '2-3d', tripType: 'oneway' }
  const plan = ok(generatePlans(p))[0]
  const s = summarize(plan, p)

  it('totals match the legs and arrival times only move forward within a day', () => {
    assert.equal(s.km, s.legs.reduce((a, l) => a + l.km, 0))
    for (const d of s.days) {
      const ts = s.timings.filter((t) => t.day === d.day)
      for (let i = 1; i < ts.length; i++) assert.ok(ts[i].arrive >= ts[i - 1].depart - 1)
    }
  })

  it('splits long rides into days with an overnight halt between them', () => {
    assert.ok(s.days.length >= 2)
    for (const d of s.days.slice(0, -1)) assert.ok(d.overnightAt)
  })

  it('always suggests starting with a full tank, and labels estimated distances', () => {
    assert.ok(s.services.some((x) => x.kind === 'fuel' && x.pointId === plan.points[0].id))
    assert.ok(['routed', 'estimate', 'mixed', 'curated'].includes(s.distanceBasis))
  })

  it('removing a dismissed service key hides it', () => {
    const key = s.services[0].key
    assert.ok(!summarize({ ...plan, dismissed: [key] }, p).services.some((x) => x.key === key))
  })
})

describe('itinerary editing', () => {
  const p: RidePrefs = { ...base, destText: 'Mahabaleshwar', tripType: 'oneway' }
  const plan = ok(generatePlans(p)).find((x) => x.points.some((pt) => pt.kind === 'waypoint'))!

  it('only optional stops can be removed; start and destination are protected', () => {
    const dest = plan.points.find((x) => x.kind === 'destination')!
    assert.equal(canRemove(plan, p, dest.id), false)
    assert.equal(removePoint(plan, p, dest.id), plan)
    const wp = plan.points.find((x) => x.kind === 'waypoint')!
    assert.equal(canRemove(plan, p, wp.id), true)
    assert.equal(removePoint(plan, p, wp.id).points.length, plan.points.length - 1)
  })

  it('adding a stop recomputes the route and keeps the start/destination in place', () => {
    const cand = candidateStops(plan)[0]
    const next = addStop(plan, p, cand.destId)
    assert.equal(next.points.length, plan.points.length + 1)
    assert.equal(next.points[0].kind, 'start')
    assert.equal(next.points[next.points.length - 1].kind, 'destination')
    assert.deepEqual(validatePlan(next), [])
    assert.equal(addStop(next, p, cand.destId), next) // no duplicates
  })

  it('reorders waypoints without moving them past the destination', () => {
    const withTwo = addStop(addStop(plan, p, candidateStops(plan)[0].destId), p, candidateStops(plan)[1].destId)
    const wps = withTwo.points.filter((x) => x.kind === 'waypoint')
    assert.ok(wps.length >= 2)
    const first = wps[0]
    assert.equal(canMove(withTwo, first.id, -1), false)
    const moved = movePoint(withTwo, first.id, 1)
    assert.notDeepEqual(moved.points.map((x) => x.id), withTwo.points.map((x) => x.id))
    assert.equal(moved.points[moved.points.length - 1].kind, 'destination')
  })

  it('a circular ride cannot drop below two waypoints', () => {
    const lp: RidePrefs = { ...base, destMode: 'loop', distance: 'custom', customKm: 150 }
    const lplan = ok(generatePlans(lp))[0]
    const wps = lplan.points.filter((x) => x.kind === 'waypoint')
    if (wps.length === 2) assert.equal(canRemove(lplan, lp, wps[0].id), false)
  })
})

describe('refinement', () => {
  it('maps the suggested prompts onto preference changes', () => {
    assert.ok(refinePrefs(base, 'Avoid highways', null).prefs.roads.includes('no-highways'))
    assert.equal(refinePrefs(base, 'Make it shorter', 160).prefs.customKm, 120)
    assert.equal(refinePrefs(base, 'Make it shorter', 160).prefs.distance, 'custom')
    assert.ok(refinePrefs(base, 'Include good breakfast stops', null).prefs.breakfast)
    assert.ok(refinePrefs(base, 'Find more winding roads', null).prefs.interests.includes('curvy'))
    assert.ok(refinePrefs(base, 'Add a waterfall stop', null).prefs.must.includes('waterfall'))
    assert.ok(refinePrefs(base, 'Avoid difficult terrain', null).prefs.roads.includes('no-difficult'))
    assert.equal(refinePrefs(base, 'Make this suitable for a beginner', null).prefs.experience, 'beginner')
    assert.ok(refinePrefs(base, 'Add more scenic viewpoints', null).prefs.interests.includes('photo'))
  })
  it('does not pretend to understand unrelated text, and leaves prefs untouched', () => {
    const r = refinePrefs(base, 'make it taste like mango', null)
    assert.equal(r.matched, false)
    assert.deepEqual(r.prefs, base)
  })
  it('does not mutate the preferences it was given', () => {
    const copy = JSON.parse(JSON.stringify(base))
    refinePrefs(base, 'avoid highways and add a waterfall stop', 100)
    assert.deepEqual(base, copy)
  })
})

describe('prototype provider', () => {
  it('is honest about what it is', () => {
    assert.equal(prototypeProvider.kind, 'prototype')
    assert.equal(prototypeProvider.liveRouting, false)
  })
  it('resolves with the same shape the engine returns', async () => {
    const r = await prototypeProvider.generate(base, { delayMs: 0 })
    assert.equal(r.ok, true)
  })
})

describe('stops on the way (specific destination)', () => {
  const trip: RidePrefs = { ...base, destText: 'Mahabaleshwar', tripType: 'oneway', duration: 'full' }
  const ids = (plan: Plan) => plan.points.map((x) => x.destId)

  it('rides through the rider’s stops in their order and marks them as theirs', () => {
    const [plan] = ok(generatePlans({ ...trip, via: ['Wai', 'Panchgani'] }))
    assert.deepEqual(ids(plan), ['pune', 'wai', 'panchgani', 'mahabaleshwar'])
    assert.ok(plan.points.filter((x) => x.mine).length === 2)
    assert.equal(validatePlan(plan).length, 0)
    const [rev] = ok(generatePlans({ ...trip, via: ['Panchgani', 'Wai'] }))
    assert.deepEqual(ids(rev), ['pune', 'panchgani', 'wai', 'mahabaleshwar'])
  })

  it('ignores empty, repeated and start/destination stops, and returns to the start on a round trip', () => {
    const [plan] = ok(generatePlans({ ...trip, tripType: 'round', via: ['', 'Wai', 'wai', 'Pune', 'Mahabaleshwar'] }))
    assert.deepEqual(ids(plan), ['pune', 'wai', 'mahabaleshwar', 'pune'])
  })

  it('rejects a stop that is not a known place instead of inventing one', () => {
    const r = generatePlans({ ...trip, via: ['Atlantis'] })
    assert.equal(r.ok, false)
    assert.equal(!r.ok && r.code, 'unresolved-stop')
    const area = generatePlans({ ...trip, via: ['Konkan'] })
    assert.ok(!area.ok && /is an area/.test(area.message))
  })

  it('takes the distance from the route, not the distance picker, when a destination is set', () => {
    const r = generatePlans({ ...trip, distance: 'u50' })
    assert.equal(r.ok, true)
    assert.ok(r.ok && !r.notes.some((n) => /could not all be met/.test(n)))
  })
})
