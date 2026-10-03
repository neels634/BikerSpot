// Book Rides state. Kept in its own persisted store so the existing BikerSpot store is untouched.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { SAMPLE_ORGANIZERS, SAMPLE_RIDES } from './data.ts'
import { cancelBooking as cancelRule, createBooking as createRule, quote, setDepartureSeats } from './service.ts'
import type { Booking, BookingInput, Organizer, Participant, Result, Ride } from './types.ts'
import { useStore } from '../store.ts'

const DEMO_USER = 'neelrides'
const lead = (name: string, phone: string): Participant => ({ fullName: name, age: 29, phone, email: 'neel@example.com', emergencyName: 'Family contact', emergencyPhone: '9811111111', bike: 'Triumph Scrambler 400 X', experience: '3to5' })

function seedBookings(now = Date.now()): Booking[] {
  const dep = (rideId: string, idx: number) => SAMPLE_RIDES.find((r) => r.id === rideId)!.departures[idx]
  const mk = (ref: string, rideId: string, depIdx: number, riders: Participant[], status: Booking['status']): Booking => {
    const ride = SAMPLE_RIDES.find((r) => r.id === rideId)!
    const q = quote(ride, riders.length, {})
    const b: Booking = {
      ref, idempotencyKey: `seed-${ref}`, userId: DEMO_USER, rideId, departureId: dep(rideId, depIdx).id, riders, addons: {}, quote: q, status,
      payment: { mode: 'mock', status: 'mock-paid', transactionId: `MOCK-${ref.slice(3)}` }, createdAt: now - 30 * 86_400_000, sample: true,
    }
    if (status === 'cancelled') return { ...b, cancelledAt: now - 20 * 86_400_000, cancelReason: 'rider', refund: { pct: 100, amount: q.total }, payment: { ...b.payment, status: 'mock-refunded' } }
    return b
  }
  return [
    mk('BS-DEMO01', 'pune-goa-coastal', 3, [lead('Neel Chandel', '9822000001')], 'confirmed'), // departed -> shows as Completed
    mk('BS-DEMO02', 'pune-konkan-escape', 1, [lead('Neel Chandel', '9822000001'), { ...lead('Aarav Kulkarni', '9822000002'), email: undefined }], 'confirmed'), // upcoming
    mk('BS-DEMO03', 'harishchandragad-offroad', 1, [lead('Neel Chandel', '9822000001')], 'cancelled'),
  ]
}

interface BookingState {
  bookings: Booking[]
  wishlist: string[]
  recent: string[]
  organizers: Organizer[] // organizer profiles created in-app
  customRides: Ride[] // rides created in-app

  book: (input: BookingInput) => Result<{ booking: Booking; reused: boolean }>
  cancel: (ref: string) => Result<Booking>
  toggleWish: (rideId: string) => void
  viewed: (rideId: string) => void
  createOrganizer: (o: Omit<Organizer, 'id' | 'ownerId' | 'sample' | 'ridesHosted'>) => Result<Organizer>
  updateOrganizer: (patch: Partial<Pick<Organizer, 'name' | 'description' | 'yearsExperience' | 'base' | 'contact'>>) => Result<Organizer>
  saveRide: (ride: Ride) => Result<Ride>
  cancelRide: (rideId: string) => Result<number>
  setSeats: (rideId: string, departureId: string, seats: number) => Result<Ride>
  reset: () => void
}

const session = () => useStore.getState().session

export const useBookingStore = create<BookingState>()(
  persist(
    (set, get) => ({
      bookings: seedBookings(),
      wishlist: [],
      recent: [],
      organizers: [],
      customRides: [],

      // The whole check-then-write happens inside one synchronous `set` callback: nothing can interleave,
      // which is the prototype's stand-in for a serialisable database transaction.
      book: (input) => {
        let out: Result<{ booking: Booking; reused: boolean }> = { ok: false, code: 'unknown', error: 'Something went wrong.' }
        set((s) => {
          const user = session()
          if (!user || user !== input.userId) {
            out = { ok: false, code: 'unauthenticated', error: 'Please sign in to book.' }
            return s
          }
          const r = createRule([...SAMPLE_RIDES, ...s.customRides], s.bookings, input, Date.now())
          if (!r.ok) {
            out = r
            return s
          }
          out = { ok: true, value: { booking: r.value.booking, reused: r.value.reused } }
          return { bookings: r.value.bookings }
        })
        return out
      },

      cancel: (ref) => {
        let out: Result<Booking> = { ok: false, code: 'unknown', error: 'Something went wrong.' }
        set((s) => {
          const user = session()
          if (!user) {
            out = { ok: false, code: 'unauthenticated', error: 'Please sign in.' }
            return s
          }
          const r = cancelRule([...SAMPLE_RIDES, ...s.customRides], s.bookings, ref, user, Date.now())
          if (!r.ok) {
            out = r
            return s
          }
          out = { ok: true, value: r.value.booking }
          return { bookings: r.value.bookings }
        })
        return out
      },

      toggleWish: (id) => set((s) => ({ wishlist: s.wishlist.includes(id) ? s.wishlist.filter((x) => x !== id) : [id, ...s.wishlist] })),
      viewed: (id) => set((s) => (s.recent[0] === id ? s : { recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, 8) })),

      createOrganizer: (o) => {
        const user = session()
        if (!user) return { ok: false, code: 'unauthenticated', error: 'Please sign in.' }
        if (get().organizers.some((x) => x.ownerId === user)) return { ok: false, code: 'exists', error: 'You already have an organizer profile.' }
        if (o.name.trim().length < 3) return { ok: false, code: 'invalid', error: 'Organizer name must be at least 3 characters.' }
        const org: Organizer = { ...o, name: o.name.trim(), id: `org-${user}`, ownerId: user, ridesHosted: 0, sample: false }
        set((s) => ({ organizers: [...s.organizers, org] }))
        return { ok: true, value: org }
      },
      updateOrganizer: (patch) => {
        const user = session()
        const org = get().organizers.find((x) => x.ownerId === user)
        if (!user || !org) return { ok: false, code: 'forbidden', error: 'No organizer profile for this account.' }
        const next = { ...org, ...patch }
        set((s) => ({ organizers: s.organizers.map((x) => (x.id === org.id ? next : x)) }))
        return { ok: true, value: next }
      },

      saveRide: (ride) => {
        const user = session()
        const org = get().organizers.find((x) => x.ownerId === user)
        if (!user || !org) return { ok: false, code: 'forbidden', error: 'Create an organizer profile first.' }
        const existing = get().customRides.find((r) => r.id === ride.id)
        if (existing && existing.ownerId !== user) return { ok: false, code: 'forbidden', error: 'You can only edit your own rides.' }
        if (!existing && SAMPLE_RIDES.some((r) => r.id === ride.id)) return { ok: false, code: 'forbidden', error: 'That ride belongs to a sample operator.' }
        if (existing) {
          // Edits may not shrink a departure below the seats already taken, nor drop a departure that has bookings.
          for (const d of ride.departures) {
            const prev = existing.departures.find((x) => x.id === d.id)
            if (prev) {
              const chk = setDepartureSeats({ ...existing, departures: [prev] }, get().bookings, d.id, d.seatsTotal)
              if (!chk.ok) return chk
            }
          }
          const dropped = existing.departures.filter((d) => !ride.departures.some((x) => x.id === d.id) && get().bookings.some((b) => b.departureId === d.id && b.status === 'confirmed'))
          if (dropped.length) return { ok: false, code: 'has-bookings', error: 'A departure with confirmed bookings cannot be removed. Cancel the ride instead.' }
        }
        const saved: Ride = { ...ride, ownerId: user, organizerId: org.id, sample: false }
        set((s) => ({ customRides: existing ? s.customRides.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...s.customRides] }))
        return { ok: true, value: saved }
      },

      cancelRide: (rideId) => {
        const user = session()
        const ride = get().customRides.find((r) => r.id === rideId)
        if (!user || !ride || ride.ownerId !== user) return { ok: false, code: 'forbidden', error: 'You can only cancel your own rides.' }
        let n = 0
        set((s) => {
          let bookings = s.bookings
          const rides = [...SAMPLE_RIDES, ...s.customRides]
          for (const b of s.bookings.filter((x) => x.rideId === rideId && x.status === 'confirmed')) {
            const r = cancelRule(rides, bookings, b.ref, b.userId, Date.now(), 'organizer')
            if (r.ok) {
              bookings = r.value.bookings
              n++
            }
          }
          return { bookings, customRides: s.customRides.map((r) => (r.id === rideId ? { ...r, status: 'cancelled' as const } : r)) }
        })
        return { ok: true, value: n }
      },

      setSeats: (rideId, depId, seats) => {
        const user = session()
        const ride = get().customRides.find((r) => r.id === rideId)
        if (!user || !ride || ride.ownerId !== user) return { ok: false, code: 'forbidden', error: 'You can only manage your own rides.' }
        const r = setDepartureSeats(ride, get().bookings, depId, seats)
        if (r.ok) set((s) => ({ customRides: s.customRides.map((x) => (x.id === rideId ? r.value : x)) }))
        return r
      },

      reset: () => set({ bookings: seedBookings(), wishlist: [], recent: [], organizers: [], customRides: [] }),
    }),
    { name: 'bikerspot-bookings-v1', partialize: (s) => ({ bookings: s.bookings, wishlist: s.wishlist, recent: s.recent, organizers: s.organizers, customRides: s.customRides }) },
  ),
)

export const useAllRides = () => {
  const custom = useBookingStore((s) => s.customRides)
  return [...custom, ...SAMPLE_RIDES]
}
export const allOrganizers = (custom: Organizer[]) => [...SAMPLE_ORGANIZERS, ...custom]
