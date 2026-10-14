import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { boundsOf, decodePolyline, mapStyles, routeLegs, type LngLat } from './geometry.ts'

// Google's reference example: (38.5, -120.2), (40.7, -120.95), (43.252, -126.453)
const SAMPLE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@'

describe('decodePolyline', () => {
  it('decodes the reference example to [lon, lat] pairs', () => {
    assert.deepEqual(decodePolyline(SAMPLE), [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]])
  })
  it('rejects a truncated string instead of returning a wrong line', () => {
    assert.throws(() => decodePolyline(SAMPLE.slice(0, -2)), /Truncated/)
  })
})

describe('routeLegs', () => {
  const at: Record<string, LngLat> = { pune: [73.85, 18.52], lonavala: [73.4, 18.75], khandala: [73.39, 18.76] }
  const coordOf = (id: string) => at[id]
  const shapes = { legs: { 'pune>lonavala': SAMPLE } }

  it('uses the road shape, reversed for the opposite direction, and marks the way back', () => {
    const legs = routeLegs(['pune', 'lonavala', 'pune'], coordOf, shapes)
    assert.equal(legs.length, 2)
    assert.equal(legs[0].road, true)
    assert.deepEqual(legs[0].coords[0], [-120.2, 38.5])
    assert.deepEqual(legs[1].coords[0], [-126.453, 43.252], 'reversed for lonavala>pune')
    assert.equal(legs[0].isReturn, false)
    assert.equal(legs[1].isReturn, true)
  })

  it('falls back to a straight line, honestly marked, when there is no shape or it is damaged', () => {
    const [plain] = routeLegs(['lonavala', 'khandala'], coordOf, shapes)
    assert.deepEqual(plain, { from: 'lonavala', to: 'khandala', coords: [at.lonavala, at.khandala], road: false, isReturn: false })
    const [broken] = routeLegs(['pune', 'lonavala'], coordOf, { legs: { 'pune>lonavala': 'zz' } })
    assert.equal(broken.road, false)
    assert.equal(routeLegs(['pune', 'pune', 'nowhere'], coordOf, null).length, 0, 'repeats and unknown places are skipped')
  })
})

describe('boundsOf', () => {
  it('returns [west, south, east, north]', () => {
    assert.deepEqual(boundsOf([[73.8, 18.5], [73.4, 18.9]]), [73.4, 18.5, 73.8, 18.9])
    assert.equal(boundsOf([]), null)
  })
})

describe('mapStyles', () => {
  it('is off until a provider is configured', () => {
    assert.equal(mapStyles({}), null)
    assert.equal(mapStyles({ VITE_MAPTILER_KEY: '  ' }), null)
    assert.equal(mapStyles({ VITE_MAP_STYLE_LIGHT: 'http://insecure.example/style.json' }), null, 'https only')
  })
  it('builds MapTiler URLs from a key, with overridable style ids', () => {
    const s = mapStyles({ VITE_MAPTILER_KEY: 'abc' })!
    assert.equal(s.light, 'https://api.maptiler.com/maps/streets-v2/style.json?key=abc')
    assert.equal(s.dark, 'https://api.maptiler.com/maps/streets-v2-dark/style.json?key=abc')
    assert.equal(mapStyles({ VITE_MAPTILER_KEY: 'abc', VITE_MAPTILER_STYLE_DARK: 'dataviz-dark' })!.dark, 'https://api.maptiler.com/maps/dataviz-dark/style.json?key=abc')
  })
  it('prefers explicit style URLs and falls back to light for dark', () => {
    assert.deepEqual(mapStyles({ VITE_MAP_STYLE_LIGHT: 'https://t.example/light', VITE_MAPTILER_KEY: 'abc' }), { light: 'https://t.example/light', dark: 'https://t.example/light' })
  })
})
