// Test-only builders for Book Rides. Real tours come from the backend; these are small in-memory examples.
import type { Departure, Participant, Ride } from './types.ts'

export const NOW = Date.parse('2026-10-03T09:00:00Z')
export const day = (n: number) => new Date(NOW + n * 86_400_000).toISOString().slice(0, 10)

export const dep = (id: string, days: number, seatsTotal = 10, booked = 0): Departure => ({ id, date: day(days), seatsTotal, booked })

export function ride(over: Partial<Ride> = {}): Ride {
  return {
    id: 'r1', title: 'Konkan Weekend', destination: 'Ganpatipule', from: 'Pune', stops: [{ name: 'Pune' }, { name: 'Ganpatipule' }],
    categories: ['coastal', 'weekend'], km: 650, days: 2, difficulty: 'Easy', basePrice: 10000, organizerId: 'o1', ownerId: 'u-org',
    soloFriendly: true, groupBookings: true, maxPerBooking: 4, minExperience: 'lt1', description: 'Two days on the coast.', experienceNote: '',
    bikeTypes: '', roads: '', season: '', inclusions: ['Lead rider'], exclusions: [], gear: [], safety: [], itinerary: [],
    addons: [{ id: 'tee', name: 'Ride tee', description: 'Per rider', price: 500, unit: 'rider' }, { id: 'van', name: 'Luggage van', description: 'Per booking', price: 1500, unit: 'booking' }],
    policy: { fullRefundDays: 7, partialDays: 3, partialPct: 50 }, images: [], departures: [dep('d1', 30), dep('d2', 5, 4, 3)], status: 'active',
    ...over,
  }
}

export const rider = (name = 'Test Rider', over: Partial<Participant> = {}): Participant => ({
  fullName: name, age: 30, phone: '9876543210', email: 'a@b.co', emergencyName: 'Contact Person', emergencyPhone: '9123456789', bike: 'Royal Enfield Classic 350', experience: '3to5', ...over,
})
