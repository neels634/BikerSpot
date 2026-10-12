// Book Rides state. Tours, organizers and bookings come from the backend (src/booking/api.ts) and are cached here
// for the signed-in rider; only the wishlist and recently viewed rides are stored on the device.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useStore } from '../store'
import * as api from './api'
import type { Booking, BookingInput, Organizer, Result, Ride } from './types'

const ok = <T,>(value: T): Result<T> => ({ ok: true, value })
const fail = (e: unknown, code = 'error'): { ok: false; error: string; code: string } => ({ ok: false, code, error: e instanceof Error ? e.message : 'Something went wrong. Try again.' })

interface BookingState {
  rides: Ride[]
  organizers: Organizer[]
  /** Bookings visible to this rider: their own, plus bookings on tours they organize. */
  bookings: Booking[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  wishlist: string[]
  recent: string[]

  load: (force?: boolean) => Promise<void>
  /** Re-fetch without switching to the loading state, so open screens (and their messages) stay put. */
  refresh: () => Promise<void>
  book: (input: BookingInput) => Promise<Result<{ booking: Booking }>>
  cancel: (ref: string) => Promise<Result<Booking>>
  toggleWish: (rideId: string) => void
  viewed: (rideId: string) => void
  createOrganizer: (o: Pick<Organizer, 'name' | 'description' | 'yearsExperience' | 'base'>) => Promise<Result<Organizer>>
  updateOrganizer: (patch: Partial<Pick<Organizer, 'name' | 'description' | 'yearsExperience' | 'base' | 'contact'>>) => Promise<Result<Organizer>>
  requestVerification: () => Promise<Result<string>>
  saveRide: (ride: Ride) => Promise<Result<Ride>>
  cancelRide: (rideId: string) => Promise<Result<number>>
  setSeats: (rideId: string, departureId: string, seats: number) => Promise<Result<true>>
  reset: () => void
}

const me = () => useStore.getState().userId
const replaceRide = (rides: Ride[], r: Ride) => (rides.some((x) => x.id === r.id) ? rides.map((x) => (x.id === r.id ? r : x)) : [r, ...rides])

export const useBookingStore = create<BookingState>()(
  persist(
    (set, get) => ({
      rides: [],
      organizers: [],
      bookings: [],
      status: 'idle',
      wishlist: [],
      recent: [],

      load: async (force) => {
        if (!force && (get().status === 'loading' || get().status === 'ready')) return
        set({ status: 'loading' })
        try {
          const [market, bookings] = await Promise.all([api.fetchMarket(), api.fetchBookings()])
          set({ ...market, bookings, status: 'ready' })
        } catch {
          set({ status: 'error' })
        }
      },

      refresh: async () => {
        try {
          const [market, bookings] = await Promise.all([api.fetchMarket(), api.fetchBookings()])
          set({ ...market, bookings, status: 'ready' })
        } catch {
          /* keep showing what we have */
        }
      },

      book: async (input) => {
        try {
          const booking = await api.createBooking(input)
          set((s) => ({ bookings: [booking, ...s.bookings.filter((b) => b.ref !== booking.ref)] }))
          // Seat counts changed on the server; refresh the tour so availability is current.
          const ride = await api.fetchRide(booking.rideId).catch(() => null)
          if (ride) set((s) => ({ rides: replaceRide(s.rides, ride) }))
          return ok({ booking })
        } catch (e) {
          return fail(e)
        }
      },

      cancel: async (ref) => {
        try {
          const booking = await api.cancelBooking(ref)
          set((s) => ({ bookings: s.bookings.map((b) => (b.ref === ref ? booking : b)) }))
          const ride = await api.fetchRide(booking.rideId).catch(() => null)
          if (ride) set((s) => ({ rides: replaceRide(s.rides, ride) }))
          return ok(booking)
        } catch (e) {
          return fail(e)
        }
      },

      toggleWish: (id) => set((s) => ({ wishlist: s.wishlist.includes(id) ? s.wishlist.filter((x) => x !== id) : [id, ...s.wishlist] })),
      viewed: (id) => set((s) => (s.recent[0] === id ? s : { recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, 8) })),

      createOrganizer: async (o) => {
        if (o.name.trim().length < 3) return { ok: false, code: 'invalid', error: 'Organizer name must be at least 3 characters.' }
        try {
          const org = await api.createOrganizer(o)
          set((s) => ({ organizers: [...s.organizers.filter((x) => x.id !== org.id), org] }))
          return ok(org)
        } catch (e) {
          return fail(e)
        }
      },
      updateOrganizer: async (patch) => {
        const org = get().organizers.find((o) => o.ownerId === me())
        if (!org) return { ok: false, code: 'forbidden', error: 'No organizer profile for this account.' }
        try {
          const next = await api.updateOrganizer(org.id, patch)
          set((s) => ({ organizers: s.organizers.map((x) => (x.id === next.id ? next : x)) }))
          return ok(next)
        } catch (e) {
          return fail(e)
        }
      },

      requestVerification: async () => {
        try {
          const at = await api.requestVerification()
          set((s) => ({ organizers: s.organizers.map((o) => (o.ownerId === me() ? { ...o, verificationRequestedAt: at } : o)) }))
          return ok(at)
        } catch (e) {
          return fail(e)
        }
      },

      saveRide: async (ride) => {
        const org = get().organizers.find((o) => o.ownerId === me())
        if (!org) return { ok: false, code: 'forbidden', error: 'Create an organizer profile first.' }
        const existing = get().rides.find((r) => r.id === ride.id)
        try {
          const saved = await api.saveTour({ ...ride, organizerId: org.id }, existing)
          set((s) => ({ rides: replaceRide(s.rides, saved) }))
          return ok(saved)
        } catch (e) {
          // Part of an edit may have been saved before the failing step; reload so the screen shows the truth.
          if (existing) void api.fetchRide(existing.id).then((r) => r && set((s) => ({ rides: replaceRide(s.rides, r) })), () => {})
          return fail(e)
        }
      },

      cancelRide: async (rideId) => {
        try {
          const n = await api.cancelTour(rideId)
          await get().refresh()
          return ok(n)
        } catch (e) {
          return fail(e)
        }
      },

      setSeats: async (rideId, depId, seats) => {
        if (!Number.isInteger(seats) || seats < 1 || seats > 60) return { ok: false, code: 'bad-capacity', error: 'Capacity must be between 1 and 60.' }
        try {
          await api.setSeats(depId, seats)
          const ride = await api.fetchRide(rideId)
          if (ride) set((s) => ({ rides: replaceRide(s.rides, ride) }))
          return ok(true as const)
        } catch (e) {
          return fail(e)
        }
      },

      reset: () => set({ rides: [], organizers: [], bookings: [], status: 'idle' }),
    }),
    {
      name: 'bikerspot-bookings-v1',
      // v2: tours and bookings moved to the backend. Drop the old sample bookings, organizers and rides kept on the device.
      version: 2,
      migrate: (old) => {
        const o = (old ?? {}) as { wishlist?: string[]; recent?: string[] }
        return { wishlist: o.wishlist ?? [], recent: o.recent ?? [] } as unknown as BookingState
      },
      partialize: (s) => ({ wishlist: s.wishlist, recent: s.recent }),
    },
  ),
)

/** Tours this rider can see (active ones, plus their own and ones they booked), loading them on first use. */
export const useAllRides = () => useBookingStore((s) => s.rides)
export const useMyOrganizer = () => {
  const userId = useStore((s) => s.userId)
  return useBookingStore((s) => s.organizers.find((o) => o.ownerId === userId))
}

/** Reload Book Rides data whenever a different rider signs in. */
let lastUser: string | null = null
useStore.subscribe((s) => {
  if (s.userId === lastUser) return
  lastUser = s.userId
  useBookingStore.getState().reset()
  if (s.userId) void useBookingStore.getState().load(true)
})
