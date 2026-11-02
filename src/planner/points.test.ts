import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { pointsFor } from './points.ts'

describe('pointsFor', () => {
  it('marks the first stop as the start, the last as the destination and the rest as stops, in order', () => {
    const p = pointsFor(['pune', 'lonavala', 'khandala', 'mumbai'])
    assert.deepEqual(p.map((x) => [x.destId, x.kind]), [['pune', 'start'], ['lonavala', 'waypoint'], ['khandala', 'waypoint'], ['mumbai', 'destination']])
    assert.equal(new Set(p.map((x) => x.id)).size, 4)
  })

  it('handles a direct route with no stops', () => {
    assert.deepEqual(pointsFor(['pune', 'satara']).map((x) => x.kind), ['start', 'destination'])
  })
})
