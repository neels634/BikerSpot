export type DestCategory = 'Hill station' | 'Fort' | 'Beach' | 'Lake' | 'Mountain pass' | 'Viewpoint' | 'Forest' | 'Heritage'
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

export interface Rider {
  username: string
  name: string
  hue: number
  bio: string
  bike?: string
  location: string
}

export interface Post {
  id: string
  author: string
  communityId?: string
  type: 'text' | 'image' | 'route' | 'ride' | 'question' | 'review' | 'event'
  content: string
  routeId?: string
  hue?: number
  createdAt: number
  likes: number
  reposts: number
  commentCount: number
}

export interface Comment {
  id: string
  author: string
  content: string
  createdAt: number
}

export interface Community {
  id: string
  name: string
  kind: 'Motorcycle' | 'Riding interest' | 'Fan space' | 'Friend group'
  brand?: string
  style?: string
  location?: string
  visibility: 'public' | 'private'
  description: string
  rules: string[]
  members: number
  hue: number
  owner: string
  custom?: boolean
  official?: boolean
  group?: 'brand' | 'creator' | 'model' | 'interest' | 'friends'
  note?: string
}

export interface Bike {
  id: string
  brand: string
  model: string
  year: number
  category: 'Commuter' | 'Naked' | 'Sports' | 'Adventure' | 'Cruiser' | 'Touring' | 'Scrambler' | 'Retro' | 'Off-road' | 'Electric'
  cc: number
  bhp: number | null
  nm: number | null
  weightKg: number | null
  fuelL: number | null
  mileage: number | null
  priceLakh: number | null
  transmission: string
  brakes: string
  suspension: string
  overview: string
  pros: string[]
  cons: string[]
  communityId?: string
  source: string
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
