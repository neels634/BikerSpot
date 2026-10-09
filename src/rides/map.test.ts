// Run with: npm test
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isDeviceOnly, toRide, toRow, validateRide } from './map.ts'

describe('ride mapping', () => {
  it('maps a backend row to the app shape', () => {
    const r = toRide({ id: '6f1c2a3b-1111-4222-8333-944455556666', route_id: 'pune-sinhagad', title: 'Sunrise', ridden_on: '2026-10-01', km: '36.0', hours: null, bike_id: null, verification: 'manual', completed: true, visibility: 'followers', notes: '' })
    assert.equal(r.date, '2026-10-01T00:00:00.000Z')
    assert.equal(r.km, 36)
    assert.equal(r.hours, undefined)
    assert.equal(r.notes, undefined)
    assert.equal(r.visibility, 'followers')
  })

  it('never sends verification or ids, and keeps the calendar day', () => {
    const row = toRow({ title: '  Ghat run  ', date: '2026-09-30T00:00:00.000Z', km: 78.04, visibility: 'public' })
    assert.equal(row.ridden_on, '2026-09-30')
    assert.equal(row.title, 'Ghat run')
    assert.equal(row.km, 78)
    assert.ok(!('verification' in row) && !('id' in row) && !('user_id' in row))
  })

  it('recognises rides that only exist on this device', () => {
    assert.ok(isDeviceOnly({ id: 'k3j9x2ab' } as never))
    assert.ok(!isDeviceOnly({ id: '6f1c2a3b-1111-4222-8333-944455556666' } as never))
  })

  it('validates rides before saving', () => {
    const today = '2026-10-09'
    assert.ok(validateRide({ km: 0, date: today, today }))
    assert.ok(validateRide({ km: 300, date: today, routeKm: 36, today }))
    assert.ok(validateRide({ km: 30, date: '2026-10-10', today }))
    assert.equal(validateRide({ km: 36, date: today, routeKm: 36, today }), null)
  })
})
