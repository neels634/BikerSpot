// Run with: npm test
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { libraryRoutes } from './library.ts'
import { daySeed, pickTours } from './tours.ts'

const dest = (r: { stops: string[] }) => r.stops[r.stops.length - 1]

describe('Tours for you', () => {
  const all = libraryRoutes()

  it('mixes Pune, Mumbai and Nashik when no city is chosen', () => {
    const t = pickTours(all, { count: 9, seed: 1 })
    assert.equal(t.length, 9)
    for (const c of ['pune', 'mumbai', 'nashik']) assert.equal(t.filter((r) => r.city === c).length, 3, c)
  })

  it('never repeats a destination', () => {
    const t = pickTours(all, { count: 12, seed: 7 })
    assert.equal(new Set(t.map(dest)).size, t.length)
  })

  it('filters to one city', () => {
    const t = pickTours(all, { count: 8, seed: 3, city: 'nashik' })
    assert.equal(t.length, 8)
    assert.ok(t.every((r) => r.city === 'nashik'))
  })

  it('prefers destinations with a photo and is stable for a seed', () => {
    const photo = new Set(all.filter((r) => r.city === 'pune').slice(0, 40).map(dest))
    const t = pickTours(all, { count: 3, seed: 5, city: 'pune', hasPhoto: (d) => photo.has(d) })
    assert.ok(t.every((r) => photo.has(dest(r))))
    assert.deepEqual(pickTours(all, { count: 6, seed: 9 }).map((r) => r.id), pickTours(all, { count: 6, seed: 9 }).map((r) => r.id))
    assert.notDeepEqual(pickTours(all, { count: 6, seed: 9 }).map((r) => r.id), pickTours(all, { count: 6, seed: 10 }).map((r) => r.id))
  })

  it('rotates once per day', () => {
    assert.equal(daySeed(new Date(2026, 9, 9, 6)), daySeed(new Date(2026, 9, 9, 23)))
    assert.notEqual(daySeed(new Date(2026, 9, 9)), daySeed(new Date(2026, 9, 10)))
  })
})
