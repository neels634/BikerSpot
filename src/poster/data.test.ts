import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { fmtMinutes, fromCuratedRoute, fromLibraryRoute, fromMonth, fromRide, monthsWithRides, posterFileName, shortBike, statsFor } from './data.ts'
import { makeProjector, placeLabels } from './layout.ts'
import { isLight, parseHex, PALETTES, withAccent } from './palettes.ts'
import { libraryRoutes } from '../planner/library.ts'
import { routes } from '../data/destinations.ts'
import type { Ride } from '../data/types.ts'
import type { ShowKey } from './types.ts'

const all: Record<ShowKey, boolean> = { distance: true, time: true, date: true, bike: true, stops: true, verification: true, username: true, qr: false }
const ride = (over: Partial<Ride> = {}): Ride => ({ id: 'r1', routeId: routes[0].id, title: 'Test', date: '2026-10-19T06:00:00.000Z', km: 121, hours: 2.1, bikeId: undefined, verification: 'manual', completed: true, visibility: 'public', ...over })

describe('poster data', () => {
  it('formats times and names', () => {
    assert.equal(fmtMinutes(125), '2h 05m')
    assert.equal(fmtMinutes(45), '45 min')
    assert.equal(shortBike('Royal Enfield Himalayan 450'), 'Himalayan 450')
    assert.equal(posterFileName('Pune → Mahabaleshwar', 'story'), 'bikerspot-pune-mahabaleshwar-story.png')
    assert.equal(posterFileName('🏍️', 'a4'), 'bikerspot-poster-a4.png')
  })

  it('builds a ride poster that keeps the logged numbers and the verification label', () => {
    const d = fromRide(ride(), null)!
    assert.equal(d.kicker, 'Completed ride')
    assert.equal(d.distance, '121 km')
    assert.equal(d.verification, 'Manual · unverified')
    assert.ok(d.pins[0].end && d.pins[d.pins.length - 1].end)
    // without road shapes every leg is a labelled straight line
    assert.ok(d.lines.every((l) => !l.road))
    assert.match(d.provenance, /dotted = straight line/)
  })

  it('refuses a ride without a route rather than inventing a map', () => {
    assert.equal(fromRide(ride({ routeId: undefined }), null), null)
  })

  it('uses road shapes when they exist and keeps routed provenance for library routes', () => {
    const r = libraryRoutes()[0]
    const seq = [r.city, ...r.stops]
    const legs: Record<string, string> = {}
    for (let i = 0; i < seq.length - 1; i++) legs[`${seq[i]}>${seq[i + 1]}`] = '_p~iF~ps|U_ulLnnqC_mqNvxq`@' // any valid polyline
    const d = fromLibraryRoute(r, { legs })
    assert.ok(d.lines.every((l) => l.road))
    assert.match(d.provenance, /road distance \(OSRM\) · engine time, no traffic$/)
    assert.equal(d.path, `/explore/routes/r/${r.id}`)
    assert.equal(d.distance, `${Math.round(r.km)} km`)
  })

  it('labels curated sample routes as estimates', () => {
    const d = fromCuratedRoute(routes[0], null)
    assert.ok(d.distance!.startsWith('≈'))
    assert.ok(d.time!.startsWith('~'))
    assert.match(d.provenance, /estimates/)
  })

  it('totals a month, counts rides without a route but does not draw them', () => {
    const rides = [ride(), ride({ id: 'r2', routeId: undefined, km: 40, hours: undefined, date: '2026-10-02T06:00:00.000Z' }), ride({ id: 'r3', date: '2026-09-30T06:00:00.000Z' })]
    const d = fromMonth(rides, 2026, 10, null)!
    assert.equal(d.rides, 2)
    assert.equal(d.distance, '161 km')
    assert.equal(d.time, undefined) // one ride has no time, so no total is claimed
    assert.match(d.provenance, /1 without a route not drawn/)
    assert.equal(fromMonth(rides, 2026, 8, null), null)
    assert.deepEqual(monthsWithRides(rides), [[2026, 10], [2026, 9]])
  })

  it('filters stats by the Show toggles and skips missing values', () => {
    const d = fromRide(ride({ hours: undefined }), null)!
    assert.deepEqual(statsFor(d, all).map((s) => s.label), ['Distance', 'Stops', 'Date'])
    assert.deepEqual(statsFor(d, { ...all, distance: false, stops: false }).map((s) => s.label), ['Date'])
  })
})

describe('poster layout', () => {
  it('fits a route inside its box', () => {
    const box = { x: 100, y: 200, w: 500, h: 300 }
    const lines = [{ road: true, coords: [[73.86, 18.52], [73.66, 17.92]] as [number, number][] }]
    const p = makeProjector(lines, [], box, 20)
    for (const c of lines[0].coords) {
      const [x, y] = p(c)
      assert.ok(x >= box.x + 19 && x <= box.x + box.w - 19 && y >= box.y + 19 && y <= box.y + box.h - 19)
    }
  })

  it('places labels without overlaps and drops a via label that cannot fit', () => {
    const bounds = { x: 0, y: 0, w: 400, h: 400 }
    const items = [
      { x: 200, y: 200, r: 10, width: 120, height: 20, end: true },
      { x: 212, y: 204, r: 6, width: 120, height: 20, end: false },
      { x: 60, y: 60, r: 10, width: 80, height: 20, end: true },
    ]
    const out = placeLabels(items, bounds)
    assert.ok(out[0] && out[2])
    const rects = out.flatMap((o, i) => (o ? [[o.align === 'left' ? o.x : o.align === 'right' ? o.x - items[i].width : o.x - items[i].width / 2, o.y - 20, items[i].width, 20]] : []))
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const [ax, ay, aw, ah] = rects[i], [bx, by, bw, bh] = rects[j]
      assert.ok(ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay, 'labels overlap')
    }
  })
})

describe('poster palettes', () => {
  it('applies a custom accent and ignores invalid colours', () => {
    assert.deepEqual(parseHex('#ff8800'), [255, 136, 0])
    assert.equal(parseHex('orange'), null)
    assert.equal(withAccent(PALETTES[0], '#FF8800').line, '#ff8800')
    assert.equal(withAccent(PALETTES[0], 'nope'), PALETTES[0])
    assert.ok(isLight('#f1ece1'))
    assert.ok(!isLight('#0b0b0c'))
  })
})
