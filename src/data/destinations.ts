import type { Collection, Destination, Route } from './types'
import { COORD_OVERRIDES, LIBRARY_DESTINATIONS } from './library/places.ts'
import { routedPath } from './library/lookup.ts'

// Illustrative sample data for the prototype. Coordinates of the original 27 places are approximate unless the
// route-library import geocoded them (COORD_OVERRIDES). The 1,000-route library adds LIBRARY_DESTINATIONS below.
const baseDestinations: Destination[] = [
  { id: 'pune', name: 'Pune', region: 'Western Maharashtra', district: 'Pune', lat: 18.52, lon: 73.86, category: 'Heritage', blurb: 'Home base for most Sahyadri rides.', hue: 24 },
  { id: 'mumbai', name: 'Mumbai', region: 'Mumbai & Konkan', district: 'Mumbai', lat: 19.08, lon: 72.88, category: 'Heritage', blurb: 'Gateway to the Konkan coast.', hue: 210 },
  { id: 'lonavala', name: 'Lonavala', region: 'Western Maharashtra', district: 'Pune', lat: 18.75, lon: 73.41, category: 'Hill station', blurb: 'Misty ghats, twisties and chikki.', hue: 150 },
  { id: 'mahabaleshwar', name: 'Mahabaleshwar', region: 'Western Maharashtra', district: 'Satara', lat: 17.92, lon: 73.66, category: 'Hill station', blurb: 'Strawberry country with sweeping valley viewpoints.', hue: 140 },
  { id: 'panchgani', name: 'Panchgani', region: 'Western Maharashtra', district: 'Satara', lat: 17.92, lon: 73.82, category: 'Hill station', blurb: 'Table-land plateau and tableland views.', hue: 120 },
  { id: 'sinhagad', name: 'Sinhagad Fort', region: 'Western Maharashtra', district: 'Pune', lat: 18.37, lon: 73.76, category: 'Fort', blurb: 'A classic sunrise ride from Pune.', hue: 30 },
  { id: 'raigad', name: 'Raigad Fort', region: 'Mumbai & Konkan', district: 'Raigad', lat: 18.23, lon: 73.44, category: 'Fort', blurb: 'Capital of the Maratha empire, high above Mahad.', hue: 20 },
  { id: 'rajmachi', name: 'Rajmachi', region: 'Western Maharashtra', district: 'Pune', lat: 18.82, lon: 73.4, category: 'Fort', blurb: 'Twin forts reached via a rugged final stretch.', hue: 45 },
  { id: 'tamhini', name: 'Tamhini Ghat', region: 'Western Maharashtra', district: 'Pune', lat: 18.46, lon: 73.43, category: 'Mountain pass', blurb: 'Waterfalls and rainforest canopy in monsoon.', hue: 160 },
  { id: 'bhimashankar', name: 'Bhimashankar', region: 'Western Maharashtra', district: 'Pune', lat: 19.07, lon: 73.54, category: 'Forest', blurb: 'Wildlife sanctuary and ancient temple.', hue: 100 },
  { id: 'harishchandragad', name: 'Harishchandragad', region: 'Western Maharashtra', district: 'Ahilyanagar', lat: 19.39, lon: 73.78, category: 'Fort', blurb: 'Famous for the Konkan Kada cliff.', hue: 15 },
  { id: 'malshej', name: 'Malshej Ghat', region: 'Western Maharashtra', district: 'Thane', lat: 19.35, lon: 73.78, category: 'Mountain pass', blurb: 'Flamingos, waterfalls and monsoon mist.', hue: 170 },
  { id: 'matheran', name: 'Matheran', region: 'Mumbai & Konkan', district: 'Raigad', lat: 18.99, lon: 73.27, category: 'Hill station', blurb: 'Vehicle-free hill town — park at Dasturi Naka.', hue: 130 },
  { id: 'alibag', name: 'Alibag', region: 'Mumbai & Konkan', district: 'Raigad', lat: 18.64, lon: 72.87, category: 'Beach', blurb: 'Easy coastal cruising with sea-fort views.', hue: 195 },
  { id: 'harihareshwar', name: 'Harihareshwar', region: 'Mumbai & Konkan', district: 'Raigad', lat: 17.99, lon: 73.02, category: 'Beach', blurb: 'Quiet beach and temple on the Konkan coast.', hue: 190 },
  { id: 'ganpatipule', name: 'Ganpatipule', region: 'Mumbai & Konkan', district: 'Ratnagiri', lat: 17.14, lon: 73.27, category: 'Beach', blurb: 'White-sand beach and coastal temple.', hue: 200 },
  { id: 'tarkarli', name: 'Tarkarli', region: 'Mumbai & Konkan', district: 'Sindhudurg', lat: 16.01, lon: 73.47, category: 'Beach', blurb: 'Clear water and the Sindhudurg sea fort.', hue: 185 },
  { id: 'amboli', name: 'Amboli Ghat', region: 'Mumbai & Konkan', district: 'Sindhudurg', lat: 15.96, lon: 74.0, category: 'Mountain pass', blurb: 'Rain-drenched pass near the Goa border.', hue: 165 },
  { id: 'kaas', name: 'Kaas Plateau', region: 'Western Maharashtra', district: 'Satara', lat: 17.72, lon: 73.82, category: 'Viewpoint', blurb: 'Valley of flowers (seasonal, usually Aug–Sep).', hue: 290 },
  { id: 'kolhapur', name: 'Kolhapur', region: 'Western Maharashtra', district: 'Kolhapur', lat: 16.7, lon: 74.24, category: 'Heritage', blurb: 'Misal, Kolhapuri chappals and Mahalaxmi temple.', hue: 35 },
  { id: 'panhala', name: 'Panhala Fort', region: 'Western Maharashtra', district: 'Kolhapur', lat: 16.81, lon: 74.11, category: 'Fort', blurb: 'Massive hill fort with big ramparts.', hue: 25 },
  { id: 'nashik', name: 'Nashik', region: 'Nashik', district: 'Nashik', lat: 20.0, lon: 73.79, category: 'Heritage', blurb: 'Vineyards, ghats and the Godavari.', hue: 330 },
  { id: 'igatpuri', name: 'Igatpuri', region: 'Nashik', district: 'Nashik', lat: 19.7, lon: 73.56, category: 'Hill station', blurb: 'Quiet hills and the Kasara ghat approach.', hue: 150 },
  { id: 'bhandardara', name: 'Bhandardara', region: 'Nashik', district: 'Ahilyanagar', lat: 19.54, lon: 73.76, category: 'Lake', blurb: 'Arthur Lake, Wilson Dam and Kalsubai views.', hue: 205 },
  { id: 'ellora', name: 'Ellora Caves', region: 'Marathwada', district: 'Chhatrapati Sambhajinagar', lat: 20.03, lon: 75.18, category: 'Heritage', blurb: 'Rock-cut temples on a long highway run.', hue: 40 },
  { id: 'lonar', name: 'Lonar Lake', region: 'Marathwada', district: 'Buldhana', lat: 19.98, lon: 76.51, category: 'Lake', blurb: 'Meteorite crater lake — long, remote riding.', hue: 175 },
  { id: 'tadoba', name: 'Tadoba', region: 'Vidarbha', district: 'Chandrapur', lat: 20.25, lon: 79.35, category: 'Forest', blurb: 'Tiger reserve at the far end of the state.', hue: 85 },
]

export const destinations: Destination[] = [
  ...baseDestinations.map((d) => (COORD_OVERRIDES[d.id] ? { ...d, ...COORD_OVERRIDES[d.id] } : d)),
  ...LIBRARY_DESTINATIONS,
]

const DEST_INDEX = new Map(destinations.map((d) => [d.id, d]))
export const destById = (id: string) => DEST_INDEX.get(id)

type Base = Omit<Route, 'road' | 'tags'>
const baseRoutes: Base[] = [
  { id: 'pune-sinhagad', name: 'Sinhagad Sunrise', from: 'pune', to: 'sinhagad', via: [], km: 36, hours: 1, categories: ['Short', 'Fort & heritage', 'Scenic'], difficulty: 'Easy', description: 'A quick pre-dawn blast out of Pune to catch the sunrise from the fort. Expect traffic on weekends after 8am.', highlights: ['Sunrise viewpoint', 'Pithla-bhakri breakfast stalls', 'Short, steep final climb'], bestSeason: 'Oct – Feb, monsoon for the mist', source: 'Sample curated route' },
  { id: 'pune-lonavala', name: 'Pune – Lonavala Express', from: 'pune', to: 'lonavala', via: [], km: 66, hours: 1.75, categories: ['Short', 'Day ride', 'Scenic'], difficulty: 'Easy', description: 'The easy classic. Take the old highway for a more relaxed ride through Dehu Road and the Lonavala ghat.', highlights: ['Tiger Point', 'Bhushi Dam', 'Chikki shops'], bestSeason: 'June – Feb', source: 'Sample curated route' },
  { id: 'pune-tamhini-mulshi', name: 'Tamhini Rainforest Run', from: 'pune', to: 'tamhini', via: [], km: 78, hours: 2.25, categories: ['Short', 'Day ride', 'Mountain', 'Scenic'], difficulty: 'Moderate', description: 'Twisty ghat riding through Mulshi and Tamhini. Watch for wet leaves and animals in monsoon.', highlights: ['Mulshi Dam', 'Waterfalls', 'Dense forest corridors'], bestSeason: 'July – Oct', source: 'Sample curated route' },
  { id: 'pune-bhimashankar', name: 'Bhimashankar Forest Trail', from: 'pune', to: 'bhimashankar', via: [], km: 112, hours: 3.25, categories: ['Day ride', 'Mountain', 'Scenic'], difficulty: 'Moderate', description: 'Rural roads, then a climbing forest road to the temple. Fuel up in Manchar.', highlights: ['Forest sanctuary', 'Temple', 'Giant squirrel sightings (with luck)'], bestSeason: 'Oct – Feb', source: 'Sample curated route' },
  { id: 'mumbai-alibag', name: 'Alibag Coastal Cruise', from: 'mumbai', to: 'alibag', via: [], km: 95, hours: 2.5, categories: ['Short', 'Day ride', 'Coastal'], difficulty: 'Easy', description: 'Highway to Pen, then relaxed coastal roads. Tide timing matters if you plan to visit Kolaba Fort.', highlights: ['Kihim beach', 'Kolaba Fort', 'Seafood lunch'], bestSeason: 'Oct – Mar', source: 'Sample curated route' },
  { id: 'mumbai-matheran', name: 'Matheran Hill Climb', from: 'mumbai', to: 'matheran', via: [], km: 100, hours: 2.75, categories: ['Day ride', 'Mountain', 'Scenic'], difficulty: 'Moderate', description: 'Ride to Neral/Dasturi Naka and finish the last stretch on foot or by horse.', highlights: ['Panorama Point', 'Red-soil paths', 'Toy train views'], bestSeason: 'Oct – May', source: 'Sample curated route' },
  { id: 'pune-mahabaleshwar', name: 'Mahabaleshwar Ghat Run', from: 'pune', to: 'mahabaleshwar', via: ['panchgani'], km: 120, hours: 3.5, categories: ['Day ride', 'Weekend', 'Mountain', 'Scenic'], difficulty: 'Moderate', description: 'Via Panchgani on the Pune–Satara corridor, with ghat riding to the plateau.', highlights: ['Table Land', 'Arthur\'s Seat', 'Strawberry farms'], bestSeason: 'Oct – May', source: 'Sample curated route' },
  { id: 'pune-raigad', name: 'Raigad Capital Trail', from: 'pune', to: 'raigad', via: [], km: 128, hours: 3.75, categories: ['Day ride', 'Weekend', 'Fort & heritage', 'Mountain'], difficulty: 'Moderate', description: 'Over the Tamhini or Varandha ghat to Mahad. The ropeway removes the fort climb.', highlights: ['Ropeway', 'Jagdishwar temple', 'Ghat roads'], bestSeason: 'Oct – Feb', source: 'Sample curated route' },
  { id: 'nashik-bhandardara', name: 'Bhandardara Lake Loop', from: 'nashik', to: 'bhandardara', via: ['igatpuri'], km: 98, hours: 2.75, categories: ['Day ride', 'Scenic', 'Mountain'], difficulty: 'Easy', description: 'Smooth roads past Igatpuri and into the Bhandardara valley. Great for beginners to touring.', highlights: ['Arthur Lake', 'Randha Falls', 'Camping'], bestSeason: 'Aug – Feb', source: 'Sample curated route' },
  { id: 'pune-harishchandragad', name: 'Harishchandragad Approach', from: 'pune', to: 'harishchandragad', via: ['malshej'], km: 168, hours: 4.75, categories: ['Weekend', 'Fort & heritage', 'Mountain'], difficulty: 'Challenging', description: 'Through Malshej Ghat to Pachnai village — last stretch is rough. Plan to trek the fort.', highlights: ['Malshej mist', 'Konkan Kada', 'Village homestays'], bestSeason: 'Sept – Jan', source: 'Sample curated route' },
  { id: 'pune-harihareshwar', name: 'Harihareshwar Konkan Coast', from: 'pune', to: 'harihareshwar', via: [], km: 178, hours: 5, categories: ['Weekend', 'Coastal', 'Scenic'], difficulty: 'Moderate', description: 'Down the Varandha ghat into the Konkan, ending on a quiet stretch of coast road.', highlights: ['Varandha ghat', 'Shrivardhan beach', 'Konkan food'], bestSeason: 'Oct – Mar', source: 'Sample curated route' },
  { id: 'pune-kolhapur', name: 'Pune – Kolhapur Highway Run', from: 'pune', to: 'kolhapur', via: ['panhala'], km: 235, hours: 5, categories: ['Weekend', 'Fort & heritage'], difficulty: 'Easy', description: 'A fast highway day with an optional detour up to Panhala Fort.', highlights: ['Panhala', 'Kolhapur misal', 'Mahalaxmi temple'], bestSeason: 'Oct – Mar', source: 'Sample curated route' },
  { id: 'pune-ellora', name: 'Pune – Ellora Heritage Ride', from: 'pune', to: 'ellora', via: [], km: 245, hours: 5.5, categories: ['Weekend', 'Fort & heritage'], difficulty: 'Easy', description: 'Highway through the Deccan plateau to the Ellora cave complex.', highlights: ['Kailasa temple', 'Daulatabad fort nearby', 'Wide open highway'], bestSeason: 'Oct – Feb', source: 'Sample curated route' },
  { id: 'pune-ganpatipule', name: 'Konkan Coast Weekender', from: 'pune', to: 'ganpatipule', via: ['kolhapur'], km: 335, hours: 8, categories: ['Weekend', 'Coastal', 'Scenic', 'Long tour'], difficulty: 'Moderate', description: 'An overnight-recommended ride via the Kumbharli or Amba ghat. Start early.', highlights: ['Ghat descents', 'Ganpatipule beach', 'Ratnagiri Alphonso (in season)'], bestSeason: 'Nov – Mar', source: 'Sample curated route' },
  { id: 'mumbai-tarkarli', name: 'Mumbai – Tarkarli Coast Tour', from: 'mumbai', to: 'tarkarli', via: ['ganpatipule'], km: 520, hours: 11, categories: ['Long tour', 'Coastal'], difficulty: 'Moderate', description: 'The full Konkan run. Highway stretches mix with coastal roads; budget two days each way if touring easy.', highlights: ['Sindhudurg Fort', 'Water sports', 'Malvani cuisine'], bestSeason: 'Nov – Feb', source: 'Sample curated route' },
  { id: 'pune-lonar', name: 'Lonar Crater Run', from: 'pune', to: 'lonar', via: ['ellora'], km: 420, hours: 9, categories: ['Long tour'], difficulty: 'Moderate', description: 'Cross Marathwada to the meteor crater lake. Services thin out — carry water and fuel buffer.', highlights: ['Crater rim', 'Ancient temples', 'Empty highways'], bestSeason: 'Oct – Feb', source: 'Sample curated route' },
  { id: 'pune-tadoba', name: 'Pune – Tadoba Grand Tour', from: 'pune', to: 'tadoba', via: ['lonar'], km: 840, hours: 16, categories: ['Long tour'], difficulty: 'Challenging', description: 'A multi-day grand tour across the state. Plan overnight halts and pre-book safari slots.', highlights: ['Cross-state crossing', 'Tiger reserve', 'Vidarbha landscapes'], bestSeason: 'Oct – Mar', source: 'Sample curated route' },
]

const META: Record<string, Pick<Route, 'road' | 'tags'>> = {
  'pune-sinhagad': { road: 'State road', tags: ['Food Stops', 'Bike Friendly'] },
  'pune-lonavala': { road: 'Highway', tags: ['Food Stops', 'Bike Friendly'] },
  'pune-tamhini-mulshi': { road: 'Ghat road', tags: ['Low Traffic'] },
  'pune-bhimashankar': { road: 'Ghat road', tags: ['Low Traffic', 'Food Stops'] },
  'mumbai-alibag': { road: 'Coastal road', tags: ['Food Stops', 'Bike Friendly'] },
  'mumbai-matheran': { road: 'Ghat road', tags: ['Food Stops'] },
  'pune-mahabaleshwar': { road: 'Ghat road', tags: ['Food Stops', 'Bike Friendly'] },
  'pune-raigad': { road: 'Ghat road', tags: ['Low Traffic'] },
  'nashik-bhandardara': { road: 'State road', tags: ['Low Traffic', 'Bike Friendly'] },
  'pune-harishchandragad': { road: 'Ghat road', tags: ['Low Traffic'] },
  'pune-harihareshwar': { road: 'Coastal road', tags: ['Low Traffic', 'Food Stops'] },
  'pune-kolhapur': { road: 'Highway', tags: ['Bike Friendly', 'Food Stops'] },
  'pune-ellora': { road: 'Highway', tags: ['Bike Friendly'] },
  'pune-ganpatipule': { road: 'Coastal road', tags: ['Low Traffic', 'Food Stops'] },
  'mumbai-tarkarli': { road: 'Coastal road', tags: ['Food Stops'] },
  'pune-lonar': { road: 'Highway', tags: ['Low Traffic'] },
  'pune-tadoba': { road: 'Highway', tags: ['Low Traffic'] },
}
/** Curated routes keep their editorial text; distance and time come from road routing over from → via → to when available. */
export const routes: Route[] = baseRoutes.map((r) => {
  const routed = routedPath([r.from, ...r.via, r.to])
  const base = { ...r, ...(META[r.id] ?? { road: 'State road' as const, tags: [] }) }
  if (!routed) return base
  return { ...base, km: Math.round(routed.km), hours: Math.round((routed.minutes / 60) * 4) / 4 || 0.25, source: `${r.source} · distance & time: OpenStreetMap road routing` }
})

export const distanceBands = [
  { id: 'vshort', label: 'Very short', hint: '< 50 km', min: 0, max: 50 },
  { id: 'short', label: 'Short', hint: '50–100 km', min: 50, max: 100 },
  { id: 'medium', label: 'Medium', hint: '100–200 km', min: 100, max: 200 },
  { id: 'long', label: 'Long', hint: '200–300 km', min: 200, max: 300 },
  { id: 'extended', label: 'Extended', hint: '300–500 km', min: 300, max: 500 },
  { id: 'touring', label: 'Touring', hint: '> 500 km', min: 500, max: Infinity },
] as const

export const routeById = (id: string) => routes.find((r) => r.id === id)

export const collections: Collection[] = [
  { id: 'forts', name: 'Maharashtra Fort Explorer', blurb: 'Climb into Maratha history, one fort at a time.', destinationIds: ['sinhagad', 'raigad', 'rajmachi', 'harishchandragad', 'panhala'] },
  { id: 'ghats', name: 'Western Ghats Collection', blurb: 'Passes, plateaus and monsoon roads.', destinationIds: ['lonavala', 'tamhini', 'malshej', 'mahabaleshwar', 'amboli', 'kaas'] },
  { id: 'coast', name: 'Coastal Maharashtra', blurb: 'Konkan beaches from Alibag to Tarkarli.', destinationIds: ['alibag', 'harihareshwar', 'ganpatipule', 'tarkarli'] },
  { id: 'hills', name: 'Hill Station Collection', blurb: 'Cool air, big views, tight hairpins.', destinationIds: ['lonavala', 'matheran', 'mahabaleshwar', 'panchgani', 'igatpuri'] },
]
