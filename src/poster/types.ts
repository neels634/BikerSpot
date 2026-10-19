// Poster studio types. A poster is PosterData (what to show, built from real ride/route data in data.ts) drawn by one
// design (render.ts) in one palette and format, with the rider's options applied.
import type { LngLat } from '../map/geometry.ts'

export type { LngLat }

export type PosterSource = 'ride' | 'plan' | 'route' | 'month'

/** One line to draw: the checked road shape, or a straight line between two places when no road shape exists. */
export interface PosterLine { coords: LngLat[]; road: boolean }

/** A place on the poster map. `end` = start or destination (drawn bigger, always labelled); `approx` = anchor/region pin (shown with ≈). */
export interface PosterPin { name: string; at: LngLat; end: boolean; approx: boolean }

export interface PosterData {
  source: PosterSource
  /** Small line above the title, e.g. "Completed ride" or "Planned route". */
  kicker: string
  /** e.g. "Pune → Mahabaleshwar" or "October 2026". */
  title: string
  /** The big word some designs use: the destination name, or the month. */
  place: string
  /** Start place name (routes and rides); empty for a month. */
  from: string
  /** Stop names between start and destination, in order. */
  via: string[]
  lines: PosterLine[]
  pins: PosterPin[]
  /** Pre-formatted values; a missing value is left off the poster, never invented. */
  distance?: string
  time?: string
  date?: string
  bike?: string
  stops?: number
  rides?: number
  places?: number
  /** Ride verification label (levelLabel), for rides only. */
  verification?: string
  /** Where the numbers come from, always printed small at the bottom (e.g. "road distance (OSRM) · engine time, no traffic"). */
  provenance: string
  /** In-app path to the route, for the optional QR code. */
  path?: string
}

export type DesignId = 'hero' | 'golden' | 'split' | 'garage' | 'album' | 'topo' | 'retro' | 'editorial' | 'night' | 'pass' | 'glass'
export type PaletteId = 'brand' | 'sahyadri' | 'monsoon' | 'sunset' | 'royal' | 'paper'
export type Format = 'story' | 'portrait' | 'square' | 'a4'
export type ShowKey = 'distance' | 'time' | 'date' | 'bike' | 'stops' | 'verification' | 'username' | 'qr'

export interface Palette {
  id: PaletteId
  name: string
  bg: string
  bg2: string
  ink: string
  mute: string
  /** Route line and accents. */
  line: string
  glow: string
  /** Decorative contour pattern (not terrain). */
  contour: string
}

/** The rider's bike as shown on the "My bike" design. */
export interface PosterBike { title: string; model?: string }

export interface PosterOptions {
  design: DesignId
  palette: Palette
  format: Format
  /** Rider's own title; falls back to data.title. */
  title: string
  /** Optional short line (e.g. "Into the clouds"); designs that use a tagline fall back to the place name. */
  caption: string
  show: Record<ShowKey, boolean>
  username?: string
  /** Absolute link encoded in the QR code (only when the rider turns it on and a public link exists). */
  qrUrl?: string
  bike?: PosterBike
}

export interface Stat { label: string; value: string }
