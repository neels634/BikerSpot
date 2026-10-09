// Security and rules tests for Book Rides, run through the real Supabase API as different riders.
// Same setup as community.test.ts: SUPABASE_URL=... SUPABASE_ANON_KEY=... npm run test:db (never production).
import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_ANON_KEY
const run = `b${Date.now().toString(36)}`

async function rider(name: string) {
  const c = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signUp({ email: `${name}.${run}@example.com`, password: 'password-123', options: { data: { username: `${name}_${run}`.slice(0, 20), display_name: name } } })
  assert.equal(error, null, error?.message)
  assert.ok(data.session, 'sign-up must return a session (turn off email confirmation for tests)')
  return { c, id: data.user!.id }
}
type Rider = Awaited<ReturnType<typeof rider>>

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const person = (name: string, phone: string, over: Record<string, unknown> = {}) => ({
  fullName: name, age: 30, phone, email: 'lead@example.com', emergencyName: 'Contact Person', emergencyPhone: '9123456789', bike: 'Royal Enfield Classic 350', experience: '3to5', ...over,
})
let n = 0
const book = (r: Rider, departure: string, riders: unknown[], addons: Record<string, unknown> = {}, idem = `key-${run}-${++n}`) =>
  r.c.rpc('create_booking', { p_departure: departure, p_riders: riders, p_addons: addons, p_idempotency_key: idem, p_payment_ref: 'MOCK-TEST' })

describe('Book Rides rules and security', { skip: !url || !key ? 'set SUPABASE_URL and SUPABASE_ANON_KEY' : false }, () => {
  let org: Rider, ana: Rider, ben: Rider, cy: Rider
  let tourId: string
  const dep: Record<string, string> = {}

  before(async () => {
    ;[org, ana, ben, cy] = await Promise.all(['orgy', 'anya', 'benn', 'cyra'].map(rider))
    const o = await org.c.from('organizers').insert({ name: 'Test Trails', base: 'Pune' }).select('id').single()
    assert.equal(o.error, null, o.error?.message)
    const t = await org.c.from('tours').insert({
      organizer_id: o.data!.id, title: 'Konkan Weekend', destination: 'Ganpatipule', start_from: 'Pune', km: 650, days: 2, difficulty: 'Easy', base_price: 10000,
      addons: [{ id: 'tee', name: 'Ride tee', description: 'Per rider', price: 500, unit: 'rider' }], policy: { fullRefundDays: 7, partialDays: 3, partialPct: 50 },
    }).select('id').single()
    assert.equal(t.error, null, t.error?.message)
    tourId = t.data!.id
    for (const [k, days, seats] of [['far', 30, 3], ['mid', 5, 4], ['near', 2, 4], ['last', 40, 1]] as const) {
      const d = await org.c.from('tour_departures').insert({ tour_id: tourId, starts_on: day(days), seats_total: seats }).select('id').single()
      assert.equal(d.error, null, d.error?.message)
      dep[k] = d.data!.id
    }
  })

  it('allows one organizer profile per rider and only your own tours', async () => {
    assert.ok((await org.c.from('organizers').insert({ name: 'Second Profile' })).error)
    const theirs = (await org.c.from('organizers').select('id').eq('owner_id', org.id).single()).data!.id
    assert.ok((await ana.c.from('tours').insert({ organizer_id: theirs, title: 'Hijack', destination: 'X', start_from: 'Y', km: 10, days: 1, difficulty: 'Easy', base_price: 1 })).error)
    assert.ok((await org.c.from('tour_departures').insert({ tour_id: tourId, starts_on: day(-1), seats_total: 5 })).error, 'past dates are rejected')
  })

  it('prices bookings on the server from the tour, including add-ons, fee and GST', async () => {
    const { data, error } = await book(ana, dep.far, [person('Ana Rao', '9876543210'), person('Ravi Rao', '9876543211', { email: undefined })], { tee: 5, bogus: 9 })
    assert.equal(error, null, error?.message)
    // 2 × 10,000 + tee capped to 2 riders (1,000) = 21,000; fee 2.5% = 525; GST 5% of 21,525 = 1,076
    assert.deepEqual([data.quote.subtotal, data.quote.platformFee, data.quote.gst, data.quote.total], [21000, 525, 1076, 22601])
    assert.equal(data.status, 'confirmed')
    assert.match(data.ref, /^BS-[A-Z2-9]{6}$/)
    assert.equal((await org.c.from('tour_departures').select('seats_booked').eq('id', dep.far).single()).data!.seats_booked, 2)
  })

  it('is idempotent and blocks a second booking for the same departure', async () => {
    const a = await book(ana, dep.mid, [person('Ana Rao', '9876543210')], {}, `idem-${run}`)
    const b = await book(ana, dep.mid, [person('Ana Rao', '9876543210')], {}, `idem-${run}`)
    assert.equal(a.error, null, a.error?.message)
    assert.equal(b.data.ref, a.data.ref)
    const c = await book(ana, dep.mid, [person('Ana Rao', '9876543210')])
    assert.match(c.error?.message ?? '', /already have a booking/)
  })

  it('never oversells, even when two riders race for the last seat', async () => {
    const over = await book(ben, dep.far, [person('Ben A', '9876500001'), person('Ben B', '9876500002', { email: undefined })])
    assert.match(over.error?.message ?? '', /Only 1 seat left/)
    const [x, y] = await Promise.all([book(ben, dep.last, [person('Ben A', '9876500001')]), book(cy, dep.last, [person('Cy A', '9876500003')])])
    assert.equal([x, y].filter((r) => !r.error).length, 1, 'exactly one rider gets the last seat')
    assert.match((x.error ?? y.error)!.message, /sold out/)
  })

  it('validates riders on the server', async () => {
    assert.match((await book(cy, dep.mid, [person('Kid', '9876500004', { age: 15 })])).error?.message ?? '', /Rider 1/)
    assert.match((await book(cy, dep.mid, [person('Cy', '9876500004', { emergencyPhone: '9876500004' })])).error?.message ?? '', /Rider 1/)
    assert.match((await book(cy, dep.mid, [person('Cy', '12345')])).error?.message ?? '', /Rider 1/)
    assert.match((await book(cy, dep.mid, [])).error?.message ?? '', /riders at a time/)
  })

  it('keeps bookings out of client hands: no direct writes, no peeking at other riders', async () => {
    assert.ok((await ben.c.from('bookings').insert({ ref: 'BS-HACKED', tour_id: tourId, departure_id: dep.mid, riders: [], rider_count: 1, quote: {}, payment: {}, idempotency_key: 'x'.repeat(10) } as never)).error)
    const mine = (await ana.c.from('bookings').select('id, riders').eq('departure_id', dep.far)).data!
    assert.equal(mine.length, 1)
    assert.ok((await ana.c.from('bookings').update({ status: 'cancelled' } as never).eq('id', mine[0].id)).error)
    assert.equal((await ben.c.from('bookings').select('id').eq('departure_id', dep.far)).data!.length, 0, 'other riders cannot see it')
    const seen = (await org.c.from('bookings').select('riders').eq('departure_id', dep.far)).data!
    assert.equal(seen[0].riders[0].phone, '9876543210', 'the organizer sees participant details for their tour')
  })

  it('lets organizers change capacity but never below seats already booked', async () => {
    const low = await org.c.from('tour_departures').update({ seats_total: 1 }).eq('id', dep.far)
    assert.ok(low.error)
    assert.equal((await org.c.from('tour_departures').update({ seats_total: 6 }).eq('id', dep.far).select('seats_total')).data![0].seats_total, 6)
    assert.equal((await ben.c.from('tour_departures').update({ seats_total: 60 }).eq('id', dep.far).select()).data!.length, 0, 'not your tour')
    assert.ok((await org.c.from('tour_departures').delete().eq('id', dep.far)).error, 'a departure with bookings cannot be removed')
  })

  it('refunds by the tour’s cancellation policy', async () => {
    const near = await book(cy, dep.near, [person('Cy A', '9876500003')])
    assert.equal(near.error, null, near.error?.message)
    const mid = await book(ben, dep.mid, [person('Ben A', '9876500001')])
    const far = (await ana.c.from('bookings').select('ref, quote').eq('departure_id', dep.far).single()).data!
    const c1 = await ana.c.rpc('cancel_booking', { p_ref: far.ref })
    assert.deepEqual(c1.data.refund, { pct: 100, amount: far.quote.total })
    assert.equal(c1.data.payment.status, 'mock-refunded')
    assert.equal((await ben.c.rpc('cancel_booking', { p_ref: mid.data.ref })).data.refund.pct, 50)
    assert.equal((await cy.c.rpc('cancel_booking', { p_ref: near.data.ref })).data.refund.pct, 0)
    assert.match((await ana.c.rpc('cancel_booking', { p_ref: far.ref })).error?.message ?? '', /already cancelled/)
    assert.match((await ben.c.rpc('cancel_booking', { p_ref: far.ref })).error?.message ?? '', /not found/, 'cannot cancel someone else’s booking')
    assert.equal((await org.c.from('tour_departures').select('seats_booked').eq('id', dep.far).single()).data!.seats_booked, 0, 'seats are released')
  })

  it('lets only the organizer cancel a tour, refunding every booking in full', async () => {
    const b = await book(ana, dep.far, [person('Ana Rao', '9876543210')])
    assert.equal(b.error, null, b.error?.message)
    assert.match((await ana.c.rpc('cancel_tour', { p_tour: tourId })).error?.message ?? '', /your own rides/)
    const res = await org.c.rpc('cancel_tour', { p_tour: tourId })
    assert.equal(res.error, null, res.error?.message)
    assert.ok(res.data >= 1)
    const after = (await ana.c.from('bookings').select('status, cancel_reason, refund').eq('ref', b.data.ref).single()).data!
    assert.deepEqual([after.status, after.cancel_reason, after.refund.pct], ['cancelled', 'organizer', 100])
    assert.equal((await ana.c.from('tours').select('status').eq('id', tourId).single()).data!.status, 'cancelled', 'riders who booked still see it')
    assert.equal((await (await rider('dora')).c.from('tours').select('id').eq('id', tourId)).data!.length, 0, 'others no longer see it')
    assert.match((await book(cy, dep.far, [person('Cy A', '9876500003')])).error?.message ?? '', /no longer available/)
  })
})
