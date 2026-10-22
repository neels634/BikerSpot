// AI Ride Planner domain types. Pure data shapes: no React, no storage.
import type { Route } from '../data/types.ts'

export type DestMode = 'specific' | 'nearby' | 'loop' | 'open'
export type TripType = 'oneway' | 'round'
export type InterestId = 'scenic' | 'mountain' | 'coastal' | 'forest' | 'curvy' | 'highways' | 'offroad' | 'history' | 'waterfall' | 'lake' | 'sunrise' | 'sunset' | 'cafe' | 'hidden' | 'photo'
export type RoadPrefId = 'smooth' | 'mixed' | 'adventure' | 'no-highways' | 'no-tolls' | 'low-traffic' | 'no-difficult'
export type Experience = 'beginner' | 'intermediate' | 'experienced' | 'advanced'
export type BikeClass = 'commuter' | 'sport' | 'cruiser' | 'adventure' | 'naked' | 'touring' | 'offroad'
export type GroupMode = 'solo' | 'friends' | 'group' | 'organized'
export type DistanceId = 'u50' | '50-100' | '100-200' | '200-300' | '300-500' | '500+' | 'custom'
export type DurationId = '2-3h' | 'half' | 'full' | 'weekend' | '2-3d' | '4-7d' | 'custom'
export type RideStyle = 'scenic' | 'balanced' | 'fastest'
export type RoadClass = Route['road']
export type Difficulty = 'Easy' | 'Moderate' | 'Challenging'

export interface RidePrefs {
  startText: string
  destMode: DestMode
  destText: string
  tripType: TripType
  distance: DistanceId
  customKm: number
  duration: DurationId
  customDays: number
  interests: InterestId[]
  roads: RoadPrefId[]
  experience: Experience
  garageId: string // '' = pick a category manually
  bikeClass: BikeClass
  group: GroupMode
  breakfast: boolean // set by refinement ("include good breakfast stops")
  must: InterestId[] // set by refinement ("add a waterfall stop"): visit a place with each trait if one fits
  /** Specific destination only: places the rider wants to ride through, in this order (place names, at most 5). */
  via: string[]
  /** How far off the route a suggested "spot along the way" may be. */
  detour: DetourId
  /** Kinds of places suggested along the way. */
  spotTypes: SpotType[]
}

export type DetourId = 'road' | 'short' | 'worth' | 'far'
export type SpotType = 'viewpoint' | 'water' | 'fort' | 'hill' | 'nature' | 'town' | 'heritage'

export type PointKind = 'start' | 'waypoint' | 'destination' | 'end'
export type ServiceKind = 'fuel' | 'food'

/** A place on the route line. Only places from the app's destination dataset can be points. */
export interface PlanPoint {
  id: string
  destId: string
  kind: PointKind
  optional: boolean
  dwellMin: number
  why: string[] // human-readable reasons this place was chosen (interest matches)
  /** A stop the rider typed in themselves ("Stops on the way"); kept in their order. */
  mine?: boolean
}

export interface Plan {
  id: string
  name: string
  style: RideStyle
  points: PlanPoint[]
  dismissed: string[] // service keys the rider removed
  departure: string // HH:MM, first day
}

export interface Leg {
  from: string
  to: string
  km: number
  hours: number
  road: RoadClass
  // routed = OpenStreetMap road routing (OSRM) from the route-library import; curated = the app's sample route library;
  // estimate = straight-line x road factor (only for places outside the routed dataset).
  basis: 'routed' | 'curated' | 'estimate'
  roads?: string[] // main roads on a turn-by-turn-checked leg, longest first
  checked?: boolean // leg was checked against roads closed to two-wheelers
  restricted?: boolean // checked, but no route avoiding a road closed to two-wheelers was found
}

export interface Service {
  key: string
  pointId: string
  kind: ServiceKind
  note: string
  minutes: number
}

export interface StopTiming {
  pointId: string
  day: number
  arrive: number // minutes from midnight (day-local)
  depart: number
}

export interface DayPlan {
  day: number
  pointIds: string[]
  km: number
  rideHours: number
  overnightAt?: string // dest id
}

export interface Warning {
  level: 'info' | 'caution'
  text: string
}

export interface PlanSummary {
  legs: Leg[] // legs[i] runs from points[i] to points[i+1]
  km: number
  rideHours: number
  dwellHours: number
  totalHours: number
  days: DayPlan[]
  timings: StopTiming[]
  services: Service[]
  difficulty: Difficulty
  roadMix: { road: RoadClass; km: number; pct: number }[]
  warnings: Warning[]
  distanceBasis: 'routed' | 'curated' | 'estimate' | 'mixed'
  longestFuelGapKm: number
}

export type PlannerErrorCode = 'unresolved-start' | 'unresolved-destination' | 'unresolved-stop' | 'no-route' | 'unavailable' | 'rate-limited'

export type GenerateResult =
  | { ok: true; plans: Plan[]; notes: string[] }
  | { ok: false; code: PlannerErrorCode; message: string; suggestions?: string[] }

export interface SavedPlan {
  id: string
  owner: string
  name: string
  notes: string
  savedAt: number
  prefs: RidePrefs
  plan: Plan
}
