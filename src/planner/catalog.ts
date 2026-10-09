// Option lists for the preference form and the curated place metadata the prototype planner reasons over.
import type { BikeClass, DestMode, DistanceId, DurationId, Experience, GroupMode, InterestId, RoadPrefId } from './types.ts'
import { LIBRARY_FUEL_TOWNS, LIBRARY_PLACE_NOTES, LIBRARY_TRAITS, PLACE_META } from '../data/library/places.ts'

export const DEST_MODES: { id: DestMode; label: string; hint: string }[] = [
  { id: 'specific', label: 'Specific destination', hint: 'e.g. Pune to Lonavala' },
  { id: 'nearby', label: 'Explore nearby', hint: 'Suggest places within range' },
  { id: 'loop', label: 'Circular ride', hint: 'Start and end at the same place' },
  { id: 'open', label: 'Open-ended scenic', hint: 'No fixed destination' },
]

export const DISTANCES: { id: DistanceId; label: string; min: number; max: number }[] = [
  { id: 'u50', label: 'Under 50 km', min: 0, max: 50 },
  { id: '50-100', label: '50–100 km', min: 50, max: 100 },
  { id: '100-200', label: '100–200 km', min: 100, max: 200 },
  { id: '200-300', label: '200–300 km', min: 200, max: 300 },
  { id: '300-500', label: '300–500 km', min: 300, max: 500 },
  { id: '500+', label: '500+ km', min: 500, max: 1400 },
  { id: 'custom', label: 'Custom', min: 0, max: 0 },
]

/** `hours` is the total time budget for single-day rides; `days` the number of riding days. */
export const DURATIONS: { id: DurationId; label: string; days: number; hours: number }[] = [
  { id: '2-3h', label: '2–3 hours', days: 1, hours: 3.25 },
  { id: 'half', label: 'Half-day ride', days: 1, hours: 6.5 },
  { id: 'full', label: 'Full-day ride', days: 1, hours: 12 },
  { id: 'weekend', label: 'Weekend trip', days: 2, hours: 0 },
  { id: '2-3d', label: '2–3 days', days: 3, hours: 0 },
  { id: '4-7d', label: '4–7 days', days: 6, hours: 0 },
  { id: 'custom', label: 'Custom', days: 0, hours: 0 },
]

export const INTERESTS: { id: InterestId; label: string }[] = [
  { id: 'scenic', label: 'Scenic routes' },
  { id: 'mountain', label: 'Mountain roads' },
  { id: 'coastal', label: 'Coastal roads' },
  { id: 'forest', label: 'Forest routes' },
  { id: 'curvy', label: 'Curvy roads' },
  { id: 'highways', label: 'Highways' },
  { id: 'offroad', label: 'Off-road trails' },
  { id: 'history', label: 'Historical destinations' },
  { id: 'waterfall', label: 'Waterfalls' },
  { id: 'lake', label: 'Lakes' },
  { id: 'sunrise', label: 'Sunrise viewpoints' },
  { id: 'sunset', label: 'Sunset viewpoints' },
  { id: 'cafe', label: 'Cafes & food stops' },
  { id: 'hidden', label: 'Hidden gems' },
  { id: 'photo', label: 'Photography locations' },
]
export const interestLabel = (id: InterestId) => INTERESTS.find((i) => i.id === id)?.label ?? id

export const ROAD_PREFS: { id: RoadPrefId; label: string }[] = [
  { id: 'smooth', label: 'Smooth roads' },
  { id: 'mixed', label: 'Mixed road conditions' },
  { id: 'adventure', label: 'Adventure-oriented roads' },
  { id: 'no-highways', label: 'Avoid highways' },
  { id: 'no-tolls', label: 'Avoid toll roads' },
  { id: 'low-traffic', label: 'Prefer less traffic' },
  { id: 'no-difficult', label: 'Avoid difficult terrain' },
]

export const EXPERIENCE: { id: Experience; label: string; hint: string; ridingCapHours: number }[] = [
  { id: 'beginner', label: 'Beginner', hint: 'Under ~1 year of regular riding', ridingCapHours: 4 },
  { id: 'intermediate', label: 'Intermediate', hint: 'Comfortable on ghats and highways', ridingCapHours: 5.5 },
  { id: 'experienced', label: 'Experienced', hint: 'Regular long-distance rider', ridingCapHours: 7 },
  { id: 'advanced', label: 'Advanced adventure', hint: 'Handles rough terrain and long days', ridingCapHours: 8 },
]

export const BIKE_CLASSES: { id: BikeClass; label: string; rangeKm: number }[] = [
  { id: 'commuter', label: 'Commuter', rangeKm: 300 },
  { id: 'sport', label: 'Sport', rangeKm: 220 },
  { id: 'cruiser', label: 'Cruiser', rangeKm: 250 },
  { id: 'adventure', label: 'Adventure tourer', rangeKm: 300 },
  { id: 'naked', label: 'Naked', rangeKm: 250 },
  { id: 'touring', label: 'Touring', rangeKm: 320 },
  { id: 'offroad', label: 'Off-road', rangeKm: 180 },
]
export const bikeClassLabel = (id: BikeClass) => BIKE_CLASSES.find((b) => b.id === id)?.label ?? id

/** Maps the garage's bike categories (src/data/types.ts) onto the planner's motorcycle classes. */
export const BIKE_CATEGORY_TO_CLASS: Record<string, BikeClass> = {
  Commuter: 'commuter', Naked: 'naked', Sports: 'sport', Adventure: 'adventure', Cruiser: 'cruiser',
  Touring: 'touring', Scrambler: 'adventure', Retro: 'cruiser', 'Off-road': 'offroad', Electric: 'commuter',
}

export const GROUPS: { id: GroupMode; label: string }[] = [
  { id: 'solo', label: 'Solo ride' },
  { id: 'friends', label: 'Ride with friends' },
  { id: 'group', label: 'Group ride' },
  { id: 'organized', label: 'Join an organized ride' },
]

/**
 * Editorial place tags for the prototype, derived from the dataset's own place descriptions
 * (src/data/destinations.ts). They are sample metadata, not surveyed facts about road or scenery quality.
 */
export const PLACE_TRAITS: Record<string, InterestId[]> = {
  pune: ['cafe', 'history'],
  mumbai: ['cafe', 'history'],
  lonavala: ['scenic', 'mountain', 'curvy', 'waterfall', 'cafe', 'photo', 'sunset'],
  mahabaleshwar: ['scenic', 'mountain', 'curvy', 'forest', 'photo', 'sunrise', 'cafe'],
  panchgani: ['scenic', 'mountain', 'photo', 'sunset', 'cafe'],
  sinhagad: ['history', 'sunrise', 'scenic', 'mountain', 'photo'],
  raigad: ['history', 'mountain', 'scenic', 'curvy', 'forest'],
  rajmachi: ['history', 'forest', 'offroad', 'hidden', 'waterfall', 'mountain'],
  tamhini: ['waterfall', 'forest', 'curvy', 'scenic', 'mountain', 'photo'],
  bhimashankar: ['forest', 'mountain', 'curvy', 'history', 'hidden'],
  harishchandragad: ['history', 'offroad', 'hidden', 'mountain', 'sunrise', 'photo'],
  malshej: ['waterfall', 'scenic', 'curvy', 'mountain', 'photo', 'lake'],
  matheran: ['forest', 'scenic', 'sunset', 'photo', 'mountain'],
  alibag: ['coastal', 'history', 'sunset', 'cafe'],
  harihareshwar: ['coastal', 'scenic', 'hidden', 'sunset', 'curvy'],
  ganpatipule: ['coastal', 'scenic', 'sunset', 'photo'],
  tarkarli: ['coastal', 'history', 'scenic', 'photo', 'hidden'],
  amboli: ['waterfall', 'forest', 'mountain', 'curvy', 'scenic', 'hidden'],
  kaas: ['scenic', 'photo', 'hidden', 'sunrise', 'mountain'],
  kolhapur: ['history', 'cafe'],
  panhala: ['history', 'scenic', 'sunset', 'photo', 'mountain'],
  nashik: ['cafe', 'history'],
  igatpuri: ['mountain', 'scenic', 'curvy', 'forest'],
  bhandardara: ['lake', 'scenic', 'sunrise', 'sunset', 'photo', 'waterfall', 'mountain'],
  ellora: ['history', 'photo'],
  lonar: ['lake', 'hidden', 'history'],
  tadoba: ['forest', 'hidden'],
  // 104 places from the 1,000-route library: traits derived from place type (see data/library/places.ts).
  ...LIBRARY_TRAITS,
}
export const traitsOf = (destId: string): InterestId[] => PLACE_TRAITS[destId] ?? []

/**
 * Places the planner never picks on its own; still valid as an explicit start/destination and in the route library.
 * A ferry point is not a ride stop, and region-level pins share coordinates with a neighbouring place.
 */
export const PLANNER_EXCLUDED = new Set(['elephanta-ferry-point', ...Object.entries(PLACE_META).filter(([, m]) => m.conf === 'region').map(([id]) => id)])

/** Places rugged enough that a road-biased bike or a beginner should treat the last stretch with caution. */
export const RUGGED_PLACES = new Set(['rajmachi', 'harishchandragad'])

/** Larger towns where fuel is normally available. General knowledge, not verified station data. */
export const FUEL_TOWNS = new Set(['pune', 'mumbai', 'nashik', 'kolhapur', 'lonavala', 'mahabaleshwar', 'panchgani', 'alibag', 'igatpuri', ...LIBRARY_FUEL_TOWNS])

/** Places that are vehicle-restricted or otherwise need special handling. */
export const PLACE_NOTES: Record<string, string> = {
  // Route-library notes first (approximate locations, trek bases, interstate) so the hand-written ones below win.
  ...LIBRARY_PLACE_NOTES,
  matheran: 'Vehicle-free hill town — park at Dasturi Naka and continue on foot or by the local transport.',
  kaas: 'Seasonal flower bloom (usually Aug–Sep); entry rules apply during the season.',
  rajmachi: 'The final stretch is rugged — a road-biased bike may need to stop short.',
  harishchandragad: 'The approach is rugged and the fort itself is a trek.',
}

/** Quick-start prompts for the refinement box. */
export const REFINE_SUGGESTIONS = [
  'Add more scenic viewpoints',
  'Avoid highways',
  'Make it shorter',
  'Include good breakfast stops',
  'Find more winding roads',
  'Add a waterfall stop',
  'Avoid difficult terrain',
  'Make this suitable for a beginner',
]

export const DEST_EXAMPLES = ['Lonavala', 'Mahabaleshwar', 'Konkan']
