// Run with: npm test
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { describeChange, meetupText, optionFor, planMeetup, replan, spotName, type MeetInput, type MeetRider } from './meetup.ts'

const riders: MeetRider[] = [
  { id: 'a', name: 'Neel', startText: 'Pune', bikeClass: 'adventure', experience: 'intermediate' },
  { id: 'b', name: 'Aarav', startText: 'Mumbai', bikeClass: 'cruiser', experience: 'experienced' },
  { id: 'c', name: 'Meera', startText: 'Nashik', bikeClass: 'naked', experience: 'intermediate' },
]
const input: MeetInput = { riders, wants: ['scenic', 'waterfall', 'curvy'], meetTime: '11:00', avoidGhat: false, excluded: [], readyAt: {} }
const ok = (i: MeetInput) => { const r = planMeetup(i); assert.equal(r.ok, true, r.ok ? '' : r.message); return (r as Extract<typeof r, { ok: true }>).options }

describe('planMeetup', () => {
  const options = ok(input)

  it('returns up to three distinct spots that are nobody’s start', () => {
    assert.ok(options.length >= 2 && options.length <= 3)
    assert.equal(new Set(options.map((o) => o.destId)).size, options.length)
    for (const o of options) for (const l of o.legs) assert.notEqual(o.destId, l.startId)
  })

  it('has every rider arrive exactly at the meet time, with departure = arrival − ride time', () => {
    for (const o of options) for (const l of o.legs) {
      assert.equal(l.arrive, 11 * 60)
      assert.ok(Math.abs(l.arrive - l.depart - l.leg.hours * 60) <= 3, 'departure matches ride time to 5-minute rounding')
    }
  })

  it('ranks by score, best first', () => {
    for (let i = 1; i < options.length; i++) assert.ok(options[i - 1].score >= options[i].score)
  })

  it('is deterministic', () => {
    assert.deepEqual(planMeetup(input), planMeetup(input))
  })

  it('rejects unknown starts, a single rider, and a group that starts together', () => {
    const bad = planMeetup({ ...input, riders: [riders[0], { ...riders[1], startText: 'Atlantis' }] })
    assert.equal(bad.ok, false)
    assert.equal(planMeetup({ ...input, riders: [riders[0]] }).ok, false)
    const same = planMeetup({ ...input, riders: [riders[0], { ...riders[1], startText: 'Pune' }] })
    assert.equal(same.ok === false && /same place/.test(same.message), true)
  })

  it('flags riders whose ride is long for their experience or beyond bike range', () => {
    const far = ok({ ...input, riders: [riders[0], { ...riders[2], startText: 'Kolhapur', bikeClass: 'sport', experience: 'beginner' }], meetTime: '14:00' })
    assert.ok(far.some((o) => o.legs.some((l) => l.notes.some((n) => n.level === 'caution'))))
  })
})

describe('replan (simulated disruptions)', () => {
  const current = ok(input)[0]

  it('a closed spot is never proposed again', () => {
    const { proposals } = replan(input, current, { type: 'closure' })
    assert.ok(proposals.length > 0)
    for (const p of proposals) assert.notEqual(p.option.destId, current.destId)
  })

  it('heavy rain proposals avoid ghat roads when an alternative exists', () => {
    const { proposals } = replan(input, current, { type: 'rain' })
    assert.ok(proposals.length > 0)
    assert.ok(proposals[0].option.legs.every((l) => l.leg.road !== 'Ghat road'), 'top proposal has no ghat-road legs')
  })

  it('a late rider: every proposal still lets that rider leave after they are ready', () => {
    const { proposals, reason } = replan(input, current, { type: 'late', riderId: 'b', minutes: 45 })
    assert.match(reason, /45 min late/)
    assert.ok(proposals.length > 0)
    const ready = current.legs[1].depart + 45
    for (const p of proposals) assert.ok(p.option.legs[1].depart >= ready, 'late rider leaves no earlier than ready time')
  })

  it('shifting the meet time re-times the same spot for everyone', () => {
    const shifted = optionFor({ ...input, meetTime: '11:45' }, current.destId)!
    assert.equal(shifted.destId, current.destId)
    assert.equal(shifted.meet, 11 * 60 + 45)
    for (let i = 0; i < shifted.legs.length; i++) assert.equal(shifted.legs[i].depart - current.legs[i].depart, 45)
  })

  it('does not mutate the input or the current plan', () => {
    const before = JSON.stringify([input, current])
    replan(input, current, { type: 'rain' })
    replan(input, current, { type: 'late', riderId: 'a', minutes: 30 })
    assert.equal(JSON.stringify([input, current]), before)
  })

  it('describeChange explains what moved', () => {
    const { proposals } = replan(input, current, { type: 'closure' })
    const lines = describeChange(current, proposals[0].option)
    assert.match(lines[0], new RegExp(`${spotName(current.destId)} → ${spotName(proposals[0].option.destId)}`))
  })
})

describe('meetupText', () => {
  it('names the spot, everyone’s departure, and carries the prototype disclaimer', () => {
    const o = ok(input)[0]
    const t = meetupText(o)
    assert.ok(t.includes(spotName(o.destId)))
    for (const r of riders) assert.ok(t.includes(r.name))
    assert.match(t, /prototype/i)
  })
})
