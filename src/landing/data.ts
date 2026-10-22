// Content for the public landing page. Distances are looked up at runtime from the routed road matrix
// (src/data/library/lookup.ts, OpenStreetMap roads via OSRM), never stored here. Pure: no React.
import { routedLeg } from '../data/library/lookup.ts'

export type City = 'pune' | 'mumbai' | 'nashik'
export const CITIES: { id: City; name: string }[] = [
  { id: 'pune', name: 'Pune' },
  { id: 'mumbai', name: 'Mumbai' },
  { id: 'nashik', name: 'Nashik' },
]

/** Weekend destinations per starting city: place id in the matrix and the short name painted on the stone. */
const STONES: Record<City, { id: string; label: string }[]> = {
  pune: [
    { id: 'sinhagad', label: 'Sinhagad' },
    { id: 'torna-fort-base', label: 'Torna' },
    { id: 'rajgad-fort-base', label: 'Rajgad' },
    { id: 'lohagad-fort-base', label: 'Lohagad' },
    { id: 'varandha-ghat', label: 'Varandha' },
    { id: 'malshej', label: 'Malshej' },
  ],
  mumbai: [
    { id: 'karjat', label: 'Karjat' },
    { id: 'awas-beach', label: 'Awas' },
    { id: 'mandwa-jetty', label: 'Mandwa' },
    { id: 'matheran', label: 'Matheran' },
    { id: 'khandala', label: 'Khandala' },
    { id: 'nagaon-beach', label: 'Nagaon' },
  ],
  nashik: [
    { id: 'anjaneri-fort-base', label: 'Anjaneri' },
    { id: 'harihar-fort-base', label: 'Harihar' },
    { id: 'kalsubai-base', label: 'Kalsubai' },
    { id: 'randha-falls', label: 'Randha' },
    { id: 'sandhan-valley-base', label: 'Sandhan' },
    { id: 'salher-fort-base', label: 'Salher' },
  ],
}

export interface Stone { id: string; label: string; km: number; minutes: number }

/** Road distance and engine time (no traffic) from the city to each destination, nearest first. */
export function stonesFrom(city: City): Stone[] {
  return STONES[city]
    .map((s) => {
      const leg = routedLeg(city, s.id)
      return leg ? { ...s, km: Math.round(leg.km), minutes: leg.minutes } : null
    })
    .filter((s): s is Stone => s !== null)
    .sort((a, b) => a.km - b.km)
}

export const fmtTime = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`)
