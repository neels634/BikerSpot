import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { CITIES, distanceKm, nearestCity } from './cities.ts'

describe('detect my city (offline)', () => {
  it('names the city for points inside it', () => {
    assert.equal(nearestCity(18.5590, 73.7868)?.label, 'Pune') // Aundh: Pune, not neighbouring Pimpri-Chinchwad
    assert.equal(nearestCity(18.5089, 73.9260)?.label, 'Pune') // Hadapsar
    assert.equal(nearestCity(18.6298, 73.7997)?.label, 'Pimpri-Chinchwad')
    assert.equal(nearestCity(19.0176, 72.8562)?.label, 'Mumbai') // Dadar
    assert.equal(nearestCity(19.1862, 72.9757)?.label, 'Thane')
    assert.equal(nearestCity(19.9512, 73.8347)?.label, 'Nashik') // Nashik Road
  })

  it('says "Near …" for places a little outside a city, and nothing far from any', () => {
    assert.equal(nearestCity(18.3436, 74.0315)?.label, 'Near Pune') // Saswad, a separate town ~27 km out
    assert.equal(nearestCity(18.8291, 74.3740)?.label, 'Near Pune') // Shirur
    assert.equal(nearestCity(18.5, 70.0), null) // out at sea
    assert.equal(nearestCity(35.0, 70.0), null) // outside India
    assert.equal(nearestCity(Number.NaN, 73), null)
  })

  it('keeps every listed city inside India and uniquely named', () => {
    for (const [, , lat, lon] of CITIES) assert.ok(lat > 6 && lat < 37 && lon > 68 && lon < 98)
    assert.equal(new Set(CITIES.map((c) => c[0])).size, CITIES.length)
    assert.ok(Math.abs(distanceKm(18.5214, 73.8545, 19.055, 72.8692) - 120) < 10, 'Pune–Mumbai is ~120 km in a straight line')
  })
})
