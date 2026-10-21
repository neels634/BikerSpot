export type DestCategory = 'Hill station' | 'Fort' | 'Beach' | 'Lake' | 'Mountain pass' | 'Viewpoint' | 'Forest' | 'Heritage' | 'Town' | 'Countryside'
export type RideCategory = 'Short' | 'Day ride' | 'Weekend' | 'Long tour' | 'Scenic' | 'Mountain' | 'Coastal' | 'Fort & heritage'
export type Verification = 'manual' | 'destination' | 'gps' | 'reviewed'

export interface Destination {
  id: string
  name: string
  region: string
  district: string
  lat: number
  lon: number
  category: DestCategory
  blurb: string
  hue: number
}

export interface Route {
  id: string
  name: string
  from: string
  to: string
  via: string[]
  km: number // road distance (approximate, sample data)
  hours: number // estimated, not guaranteed
  categories: RideCategory[]
  difficulty: 'Easy' | 'Moderate' | 'Challenging'
  road: 'Highway' | 'State road' | 'Ghat road' | 'Coastal road'
  tags: ('Bike Friendly' | 'Low Traffic' | 'Food Stops')[]
  description: string
  highlights: string[]
  bestSeason: string
  source: string
}

/** A motorcycle model riders can pick (garage, ride log, booking, planner). Names only, no specs. */
export interface Bike {
  id: string
  brand: string
  model: string
  category: 'Commuter' | 'Naked' | 'Sports' | 'Adventure' | 'Cruiser' | 'Touring' | 'Scrambler' | 'Retro' | 'Off-road' | 'Electric'
  /** Colour of the illustrated artwork shown when the rider has no photo of the bike. */
  hue: number
}

export interface Ride {
  id: string
  routeId?: string
  title: string
  date: string // ISO
  km: number
  hours?: number
  bikeId?: string
  verification: Verification
  completed: boolean
  visibility: 'public' | 'followers' | 'private'
  notes?: string
}

export interface Achievement {
  id: string
  name: string
  description: string
  rule: string
  kind: 'distance' | 'rides' | 'explore'
  target: number
  icon: 'flag' | 'road' | 'compass' | 'mountain' | 'waves' | 'castle' | 'flame'
}

export interface Collection {
  id: string
  name: string
  blurb: string
  destinationIds: string[]
}
