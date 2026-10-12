// Offline "detect my city": matches GPS coordinates to the nearest city in this list, entirely on the device.
// Coordinates are never sent anywhere or stored; only the matched city name is put in the profile.
// City points from OpenStreetMap (Nominatim / Photon, © OpenStreetMap contributors, ODbL), looked up 2026-10-12.

/** [name, state, lat, lon] */
export const CITIES: [string, string, number, number][] = [
  ['Mumbai', 'Maharashtra', 19.055, 72.8692],
  ['Thane', 'Maharashtra', 19.1943, 72.9702],
  ['Navi Mumbai', 'Maharashtra', 19.0758, 72.9952],
  ['Kalyan', 'Maharashtra', 19.2397, 73.1366],
  ['Vasai-Virar', 'Maharashtra', 19.4498, 72.8121],
  ['Panvel', 'Maharashtra', 18.9895, 73.1222],
  ['Pune', 'Maharashtra', 18.5214, 73.8545],
  ['Pimpri-Chinchwad', 'Maharashtra', 18.6279, 73.801],
  ['Nashik', 'Maharashtra', 20.0112, 73.7902],
  ['Nagpur', 'Maharashtra', 21.1498, 79.0821],
  ['Chhatrapati Sambhajinagar', 'Maharashtra', 19.8773, 75.339],
  ['Kolhapur', 'Maharashtra', 16.7028, 74.2405],
  ['Solapur', 'Maharashtra', 17.67, 75.9008],
  ['Satara', 'Maharashtra', 17.6883, 74.0042],
  ['Sangli', 'Maharashtra', 16.8503, 74.5949],
  ['Ahilyanagar', 'Maharashtra', 19.093, 74.7493],
  ['Amravati', 'Maharashtra', 20.9316, 77.7588],
  ['Akola', 'Maharashtra', 20.7117, 77.0026],
  ['Jalgaon', 'Maharashtra', 21.0101, 75.5696],
  ['Nanded', 'Maharashtra', 19.1693, 77.311],
  ['Latur', 'Maharashtra', 18.3982, 76.5626],
  ['Dhule', 'Maharashtra', 20.898, 74.7732],
  ['Ratnagiri', 'Maharashtra', 16.9934, 73.2954],
  ['Lonavala', 'Maharashtra', 18.7549, 73.4017],
  ['Alibag', 'Maharashtra', 18.6498, 72.8765],
  ['Malegaon', 'Maharashtra', 20.5576, 74.5247],
  ['Baramati', 'Maharashtra', 18.1479, 74.5734],
  ['Karad', 'Maharashtra', 17.2852, 74.1822],
  ['Chandrapur', 'Maharashtra', 19.9508, 79.2987],
  ['Wardha', 'Maharashtra', 20.7465, 78.5998],
  ['Beed', 'Maharashtra', 18.9904, 75.7542],
  ['Jalna', 'Maharashtra', 19.8393, 75.8819],
  ['Palghar', 'Maharashtra', 19.6967, 72.7695],
  ['Igatpuri', 'Maharashtra', 19.6953, 73.5651],
  ['Shirdi', 'Maharashtra', 19.7668, 74.4754],
  ['Sinnar', 'Maharashtra', 19.8453, 74.0],
  ['Junnar', 'Maharashtra', 19.2094, 73.8772],
  ['Mahabaleshwar', 'Maharashtra', 17.9243, 73.6576],
  ['Panaji', 'Goa', 15.499, 73.8282],
  ['Margao', 'Goa', 15.2729, 73.9583],
  ['Bengaluru', 'Karnataka', 12.9768, 77.5901],
  ['Belagavi', 'Karnataka', 15.8573, 74.5069],
  ['Hyderabad', 'Telangana', 17.3606, 78.4741],
  ['Chennai', 'Tamil Nadu', 13.0801, 80.2808],
  ['Delhi', 'Delhi', 28.6139, 77.209],
  ['Kolkata', 'West Bengal', 22.5726, 88.3639],
  ['Ahmedabad', 'Gujarat', 23.0215, 72.5801],
  ['Surat', 'Gujarat', 21.2095, 72.8317],
  ['Vadodara', 'Gujarat', 22.2973, 73.1943],
  ['Indore', 'Madhya Pradesh', 22.7204, 75.8682],
  ['Bhopal', 'Madhya Pradesh', 23.2585, 77.402],
  ['Jaipur', 'Rajasthan', 26.9155, 75.819],
  ['Lucknow', 'Uttar Pradesh', 26.8381, 80.9346],
  ['Chandigarh', 'Chandigarh', 30.7334, 76.7797],
  ['Kochi', 'Kerala', 9.9679, 76.2444],
]

/** Within this distance the rider is "in" the city; up to NEAR_KM they are "near" it; beyond that there's no match. */
export const IN_CITY_KM = 20
export const NEAR_KM = 80

const rad = (d: number) => (d * Math.PI) / 180
export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number) {
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLon - aLon) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/**
 * Big metros pull neighbourhoods on a shared border towards themselves (e.g. Aundh is in Pune, though Pimpri-Chinchwad's
 * centre point is slightly nearer). Distances are divided by this weight when choosing the city.
 */
const METRO_WEIGHT: Record<string, number> = {
  Mumbai: 1.6, Pune: 1.6, Delhi: 1.6, Bengaluru: 1.6, Hyderabad: 1.6, Chennai: 1.6, Kolkata: 1.6, Ahmedabad: 1.4, Nagpur: 1.3, Nashik: 1.3,
}

export interface CityMatch { city: string; state: string; km: number; label: string }

/** Nearest listed city, labelled for the profile ("Pune" or "Near Satara"), or null if nothing is close. */
export function nearestCity(lat: number, lon: number): CityMatch | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  let best: (CityMatch & { score: number }) | null = null
  for (const [city, state, cLat, cLon] of CITIES) {
    const km = distanceKm(lat, lon, cLat, cLon)
    const score = km / (METRO_WEIGHT[city] ?? 1)
    if (!best || score < best.score) best = { city, state, km, label: city, score }
  }
  if (!best || best.km > NEAR_KM) return null
  return { city: best.city, state: best.state, km: Math.round(best.km), label: best.km <= IN_CITY_KM ? best.city : `Near ${best.city}` }
}
