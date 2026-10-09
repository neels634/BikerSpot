import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { destById, destinations, routes } from '../data/destinations.ts'
import { PLACE_META } from '../data/library/places.ts'
import { RAW_LIBRARY_ROUTES } from '../data/library/routes.ts'
import { routedLeg } from '../data/library/lookup.ts'
import { leg } from './geo.ts'
import { PLANNER_EXCLUDED, traitsOf } from './catalog.ts'
import { destinationOf, filterLibrary, emptyLibraryFilters, itineraryFor, libraryDestinations, libraryRoutes, planFromRoute, routeOptionsTo } from './library.ts'
import { defaultPrefs } from './store.ts'
import { validatePlan } from './engine.ts'

describe('route library data', () => {
  const all = libraryRoutes()

  it('imports all 1,000 routes with unique ids', () => {
    assert.equal(RAW_LIBRARY_ROUTES.length, 1000)
    assert.equal(new Set(all.map((r) => r.id)).size, 1000)
  })

  it('starts every route in Pune, Mumbai or Nashik and resolves every stop to a known place', () => {
    for (const r of all) {
      assert.ok(['pune', 'mumbai', 'nashik'].includes(r.city), r.id)
      for (const s of r.stops) assert.ok(destById(s), `${r.id}: unknown stop ${s}`)
    }
  })

  it('has a positive road-routed distance and time for every leg', () => {
    for (const r of all) {
      assert.equal(r.legs.length, r.stops.length, r.id)
      for (const l of r.legs) {
        // A zero leg is only allowed between two stops pinned to the same point (a region-level pin and its anchor).
        const samePin = destById(l.from)!.lat === destById(l.to)!.lat && destById(l.from)!.lon === destById(l.to)!.lon
        if (samePin) assert.ok([l.from, l.to].some((id) => PLACE_META[id].conf === 'region'), `${r.id} ${l.from}>${l.to} same point without a region pin`)
        else {
          assert.ok(l.km > 0, `${r.id} ${l.from}>${l.to} km`)
          assert.ok(l.minutes > 0, `${r.id} ${l.from}>${l.to} minutes`)
        }
      }
      assert.ok(Math.abs(r.km - r.legs.reduce((a, l) => a + l.km, 0)) < 0.2, r.id)
    }
  })

  it('never routes a library leg over a road closed to two-wheelers', () => {
    const bad = all.flatMap((r) => r.legs.filter((l) => l.restricted).map((l) => `${r.id} ${l.from}>${l.to}`))
    assert.deepEqual(bad, [])
  })

  it('road distance is never shorter than the straight line (geocoding/routing sanity)', () => {
    const R = 6371
    const rad = (d: number) => (d * Math.PI) / 180
    for (const r of all) {
      for (const l of r.legs) {
        const a = destById(l.from)!
        const b = destById(l.to)!
        const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
        const straight = 2 * R * Math.asin(Math.sqrt(h))
        assert.ok(l.km >= straight * 0.98, `${r.id} ${l.from}>${l.to}: ${l.km} km road vs ${straight.toFixed(1)} km straight`)
      }
    }
  })

  it('records how every place was located', () => {
    for (const d of destinations) assert.ok(PLACE_META[d.id], `no provenance for ${d.id}`)
  })

  it('keeps region-level pins and the ferry point out of automatic planner suggestions', () => {
    for (const [id, m] of Object.entries(PLACE_META)) if (m.conf === 'region') assert.ok(PLANNER_EXCLUDED.has(id), id)
    assert.ok(PLANNER_EXCLUDED.has('elephanta-ferry-point'))
  })

  it('gives every new place interest traits so the planner can use it', () => {
    for (const d of destinations) assert.ok(traitsOf(d.id).length > 0, `no traits for ${d.id}`)
  })
})

describe('long-way-round legs', () => {
  it('flags legs that go far around a ghat or reservoir', () => {
    const legs = libraryRoutes().flatMap((r) => r.legs)
    const flagged = legs.filter((l) => l.longWayRound)
    assert.ok(flagged.length > 0)
    for (const l of flagged) assert.ok(l.km >= l.straightKm * 3.5 && l.km - l.straightKm >= 15)
    const bt = legs.find((l) => l.from === 'bamnoli' && l.to === 'tapola')
    if (bt) assert.ok(bt.longWayRound, 'Bamnoli > Tapola crosses the reservoir only by boat')
  })
})

describe('planner legs use road routing', () => {
  it('marks legs between library places as routed', () => {
    const l = leg('pune', 'lonavala')
    assert.equal(l.basis, 'routed')
    assert.equal(l.km, Math.round(routedLeg('pune', 'lonavala')!.km))
  })

  it('updates the prototype curated routes to routed distances', () => {
    const r = routes.find((x) => x.id === 'pune-lonavala')!
    assert.match(r.source, /OpenStreetMap road routing/)
    assert.ok(r.km > 40 && r.km < 90, `${r.km}`)
  })
})

describe('route options for one destination', () => {
  it('lists routes ending at the destination before routes passing through, sorted by distance', () => {
    const opts = routeOptionsTo('bhandardara', { city: 'nashik' })
    assert.ok(opts.length > 1)
    const firstPass = opts.findIndex((o) => o.passThrough)
    const ending = firstPass === -1 ? opts : opts.slice(0, firstPass)
    for (const o of ending) assert.equal(destinationOf(o.route), 'bhandardara')
    for (let i = 1; i < ending.length; i++) assert.ok(ending[i - 1].route.km <= ending[i].route.km)
    if (firstPass !== -1) for (const o of opts.slice(firstPass)) assert.ok(o.passThrough)
  })

  it('sorts by ride time when asked', () => {
    const opts = routeOptionsTo('lonavala', { city: 'mumbai', sort: 'time' }).filter((o) => !o.passThrough)
    for (let i = 1; i < opts.length; i++) assert.ok(opts[i - 1].route.minutes <= opts[i].route.minutes)
  })

  it('counts destinations per city', () => {
    const d = libraryDestinations('pune')
    assert.ok(d.length > 10)
    assert.equal(d.reduce((a, x) => a + x.count, 0), libraryRoutes().filter((r) => r.city === 'pune').length)
  })

  it('filters by text, city and difficulty', () => {
    const res = filterLibrary({ ...emptyLibraryFilters, q: 'kaas', city: 'pune', difficulty: 'Moderate' })
    for (const r of res) {
      assert.equal(r.city, 'pune')
      assert.equal(r.difficulty, 'Moderate')
      assert.ok(r.stops.includes('kaas') || /kaas/i.test(r.name + r.theme))
    }
  })
})

describe('library itinerary', () => {
  const r = libraryRoutes().find((x) => x.stops.length >= 4)!
  const base = defaultPrefs()

  it('keeps the exact stop order as a valid planner plan', () => {
    const plan = planFromRoute(r)
    assert.deepEqual(plan.points.map((p) => p.destId), [r.city, ...r.stops])
    assert.deepEqual(validatePlan(plan), [])
  })

  it('builds a timed itinerary whose riding time equals the routed time', () => {
    const { plan, summary } = itineraryFor(r, base, '06:30')
    assert.equal(summary.legs.length, r.stops.length)
    assert.ok(Math.abs(summary.rideHours * 60 - r.minutes) <= r.stops.length * 5, `${summary.rideHours * 60} vs ${r.minutes}`)
    assert.equal(summary.distanceBasis, 'routed')
    // Multi-day rides list the overnight stop twice (arrive day n, depart day n+1).
    assert.ok(summary.timings.length >= r.stops.length + 1)
    for (const pt of plan.points) assert.ok(summary.timings.some((t) => t.pointId === pt.id), pt.destId)
    assert.equal(summary.timings[0].depart, 6 * 60 + 30)
  })
})
