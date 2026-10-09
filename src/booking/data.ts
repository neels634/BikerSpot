// Fixed browse metadata for Book Rides: ride categories and destination shortcuts. Tours, organizers and
// bookings are real and come from the backend (supabase/migrations/*_book_rides.sql).
import { destPhoto, slotPhoto } from '../data/photos.ts'
import type { CategoryId } from './types.ts'

const SNOW = slotPhoto('login')
const RIDER = slotPhoto('hero-sunset')
const MOTO = slotPhoto('hero-bikes')
const D = destPhoto

export const CATEGORIES: { id: CategoryId; label: string; blurb: string; image?: string; hue: number }[] = [
  { id: 'weekend', label: 'Weekend Getaways', blurb: '1–3 days, close to home', image: D('mahabaleshwar'), hue: 28 },
  { id: 'mountain', label: 'Mountain Adventures', blurb: 'Passes, ghats and high roads', image: SNOW, hue: 215 },
  { id: 'coastal', label: 'Coastal Rides', blurb: 'Sea breeze and beach roads', image: D('harihareshwar'), hue: 195 },
  { id: 'long', label: 'Long-Distance Tours', blurb: 'Multi-day expeditions', image: RIDER, hue: 24 },
  { id: 'offroad', label: 'Off-Road Adventures', blurb: 'Trails, dirt and mud', image: D('harishchandragad'), hue: 95 },
  { id: 'heritage', label: 'Heritage Rides', blurb: 'Forts, caves and old towns', image: D('raigad'), hue: 35 },
  { id: 'night', label: 'Night Rides', blurb: 'Quiet roads after dark', image: MOTO, hue: 250 },
  { id: 'beginner', label: 'Beginner-Friendly', blurb: 'Easy pace, supported group', image: D('bhandardara'), hue: 150 },
]
export const categoryLabel = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.label ?? id

/** Search shortcuts; the ride count next to each is computed from live tours. */
export const POPULAR_DESTINATIONS: { name: string; match: string; image?: string; hue: number }[] = [
  { name: 'Goa', match: 'goa', image: D('tarkarli'), hue: 195 },
  { name: 'Konkan coast', match: 'konkan', image: D('ganpatipule'), hue: 200 },
  { name: 'Mahabaleshwar', match: 'mahabaleshwar', image: D('mahabaleshwar'), hue: 140 },
  { name: 'Leh, Ladakh', match: 'leh', image: SNOW, hue: 215 },
  { name: 'Spiti Valley', match: 'spiti', image: RIDER, hue: 24 },
  { name: 'Raigad Fort', match: 'raigad', image: D('raigad'), hue: 20 },
]

export const PAYMENT_NOTE = 'Tours and bookings are real. Payment is a mock checkout for now: no money is charged or refunded.'
