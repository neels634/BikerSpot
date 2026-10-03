// Book Rides domain types. Pure data shapes: no React, no storage.

export type CategoryId = 'weekend' | 'mountain' | 'coastal' | 'long' | 'offroad' | 'heritage' | 'night' | 'beginner'
export type Difficulty = 'Easy' | 'Moderate' | 'Challenging'
export type ExperienceId = 'new' | 'lt1' | '1to3' | '3to5' | '5plus'

export interface Organizer {
  id: string
  name: string
  description: string
  yearsExperience: number
  ridesHosted: number // sample figure for sample organizers; derived for real ones
  base: string
  contact?: string
  ownerId?: string // username of the BikerSpot account that owns it (undefined for sample organizers)
  sample: boolean
}

export interface Departure {
  id: string
  date: string // YYYY-MM-DD
  seatsTotal: number
  reserved: number // seats already taken by riders outside this prototype's own bookings (sample data)
}

export interface DayPlan {
  day: number
  title: string
  from: string
  to: string
  km: number
  departure: string
  stops: string[]
  fuel?: string
  overnight?: string
}

export interface Addon {
  id: string
  name: string
  description: string
  price: number
  unit: 'rider' | 'booking'
}

export interface CancelPolicy {
  fullRefundDays: number // cancel at least this many days before departure -> 100%
  partialDays: number // cancel at least this many days before -> partialPct
  partialPct: number // 0-100
}

export interface Stop {
  name: string
  destId?: string // id in the existing Maharashtra destination dataset, when it exists
}

export interface Ride {
  id: string
  title: string
  destination: string
  from: string
  stops: Stop[]
  categories: CategoryId[]
  km: number
  days: number
  difficulty: Difficulty
  basePrice: number // INR per rider
  organizerId: string
  ownerId?: string // set for rides created in-app; only this user may manage them
  soloFriendly: boolean
  groupBookings: boolean
  maxPerBooking: number
  minExperience: ExperienceId
  description: string
  experienceNote: string
  bikeTypes: string
  roads: string
  season: string
  inclusions: string[]
  exclusions: string[]
  gear: string[]
  safety: string[]
  itinerary: DayPlan[]
  addons: Addon[]
  policy: CancelPolicy
  images: string[]
  departures: Departure[]
  rating: { avg: number; count: number } | null // sample figures only; always shown as "sample"
  sample: boolean
  status: 'active' | 'cancelled'
}

export interface Participant {
  fullName: string
  age: number
  phone: string
  email?: string
  emergencyName: string
  emergencyPhone: string
  bike: string
  experience: ExperienceId
}

export interface PriceLine { label: string; amount: number }
export interface Quote {
  riders: number
  perRider: number
  base: number
  addonLines: PriceLine[]
  addons: number
  subtotal: number
  platformFee: number
  gst: number
  total: number
}

export type PaymentStatus = 'mock-paid' | 'mock-refunded' | 'mock-partially-refunded'

export interface Booking {
  ref: string
  idempotencyKey: string
  userId: string
  rideId: string
  departureId: string
  riders: Participant[]
  addons: Record<string, number> // addon id -> quantity
  quote: Quote
  status: 'confirmed' | 'cancelled'
  payment: { mode: 'mock'; status: PaymentStatus; transactionId: string }
  createdAt: number
  cancelledAt?: number
  cancelReason?: 'rider' | 'organizer'
  refund?: { pct: number; amount: number }
  sample?: boolean
}

export type DisplayStatus = 'upcoming' | 'completed' | 'cancelled'

export interface BookingInput {
  userId: string
  rideId: string
  departureId: string
  riders: Participant[]
  addons: Record<string, number>
  idempotencyKey: string
  payment: { mode: 'mock'; transactionId: string }
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string; code: string }
