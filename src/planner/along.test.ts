import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_DETOUR, DEFAULT_SPOT_TYPES, detourKm, offLabel, spotsAlong, spotTypeOf, type LngLat } from './along.ts'
import { destById } from '../data/destinations.ts'
import type { Destination } from '../data/types.ts'

const place = (id: string, lat: number, lon: number, category: Destination['category'] = 'Lake'): Destination =>
  ({ id, name: id, region: '', district: '', lat, lon, category, blurb: '', hue: 0 })

// A straight north–south line about 111 km long along longitude 74.
const line: LngLat[] = [[74, 19], [74, 18]]

describe('spots along the way', () => {
  it('defaults to a short detour of 5 km and leaves heritage sites out', () => {
    assert.equal(DEFAULT_DETOUR, 'short')
    assert.equal(detourKm(DEFAULT_DETOUR), 5)
    assert.ok(!DEFAULT_SPOT_TYPES.includes('heritage'))
  })

  it('keeps places within the detour, orders them along the route and measures how far off they are', () => {
    const places = [
      place('near-end', 18.1, 74.02), // ~2 km off, ~100 km along
      place('on-road', 18.9, 74.0), // on the line, ~11 km along
      place('too-far', 18.5, 74.2), // ~21 km off
    ]
    const s = spotsAlong(line, { maxOffKm: 5, types: ['water'], places })
    assert.deepEqual(s.map((x) => x.destId), ['on-road', 'near-end'])
    assert.equal(s[0].offKm, 0)
    assert.ok(Math.abs(s[0].atKm - 11) <= 1)
    assert.ok(s[1].offKm > 1.5 && s[1].offKm < 2.5)
    assert.equal(spotsAlong(line, { maxOffKm: 25, types: ['water'], places }).length, 3)
  })

  it('filters by kind and skips places already on the route', () => {
    const places = [place('lake', 18.5, 74.01, 'Lake'), place('fort', 18.5, 74.01, 'Fort'), place('stop', 18.5, 74.0, 'Town')]
    assert.deepEqual(spotsAlong(line, { maxOffKm: 5, types: ['fort'], places }).map((x) => x.destId), ['fort'])
    assert.deepEqual(spotsAlong(line, { maxOffKm: 5, types: ['water', 'fort', 'town'], places, exclude: ['stop'] }).map((x) => x.destId).sort(), ['fort', 'lake'])
    assert.deepEqual(spotsAlong(line, { maxOffKm: 5, types: [], places }), [])
  })

  it('finds real places near the Pune → Satara road', () => {
    const a = destById('pune')!, b = destById('satara')!
    const s = spotsAlong([[a.lon, a.lat], [b.lon, b.lat]], { maxOffKm: 12, types: DEFAULT_SPOT_TYPES, exclude: ['pune', 'satara'] })
    assert.ok(s.length > 0)
    assert.ok(s.every((x) => x.offKm <= 12 && x.destId !== 'pune'))
  })

  it('labels distances honestly', () => {
    assert.equal(offLabel(0.3), 'on the road')
    assert.equal(offLabel(2.9), '≈ 2.9 km off the road')
    assert.equal(spotTypeOf('Mountain pass'), 'viewpoint')
  })
})
