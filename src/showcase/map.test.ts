import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { garageRow, highlightRow, isDeviceGarage, isDevicePhoto, photoPath, toGarage, toHighlight } from './map.ts'

const RIDE = '0b5a6f3e-2f0b-4a8e-9a51-7f6f9f2f0c11'

describe('showcase mapping', () => {
  it('maps garage rows both ways', () => {
    const g = toGarage({ id: 'x', bike_id: 're-himalayan-450', status: 'owned', year: 2024, nickname: '', mods: 'Crash guard' })
    assert.deepEqual(g, { id: 'x', bikeId: 're-himalayan-450', status: 'owned', year: 2024, nickname: undefined, mods: 'Crash guard' })
    const photo = photoPath(RIDE, RIDE)
    assert.equal(toGarage({ id: 'x', bike_id: 'b', status: 'owned', photo_path: photo }).photoPath, photo)
    assert.equal(toGarage({ id: 'x', bike_id: 'b', status: 'owned', photo_path: '../other/file.png' }).photoPath, undefined, 'malformed path ignored')
    assert.ok(!('photo_path' in garageRow({ bikeId: 'b', status: 'owned', photoPath: photo })), 'photos are set by setBikePhoto, not the edit form')
    assert.deepEqual(garageRow({ bikeId: 'b', status: 'dream', nickname: '  Yeti  ' }), { bike_id: 'b', status: 'dream', year: null, nickname: 'Yeti', mods: '' })
  })

  it('links highlights only to the rider’s own uploaded rides', () => {
    const h = { kind: 'best' as const, title: ' Dawn ', description: '', rideId: RIDE }
    assert.equal(highlightRow(h, [RIDE]).ride_id, RIDE)
    assert.equal(highlightRow(h, []).ride_id, null, 'not one of my rides')
    assert.equal(highlightRow({ ...h, rideId: 'local123' }, [RIDE]).ride_id, null, 'device-only id')
    assert.equal(highlightRow(h, [RIDE]).title, 'Dawn')
    assert.equal(toHighlight({ kind: 'dream', title: 'Ladakh', description: null, location: '', ride_id: null }).rideId, undefined)
  })

  it('recognises device-only data and builds storage paths', () => {
    assert.ok(isDeviceGarage({ id: 'k3j2h1', bikeId: 'b', status: 'owned' }))
    assert.ok(!isDeviceGarage({ id: RIDE, bikeId: 'b', status: 'owned' }))
    assert.ok(isDevicePhoto({ id: 'a', src: 'data:image/jpeg;base64,AA' }))
    assert.ok(!isDevicePhoto({ id: 'a', src: 'https://x/sign/a.jpg', path: 'u/a.jpg' }))
    assert.equal(photoPath('u1', 'p1'), 'u1/p1.jpg')
  })
})
