// Builds what a poster shows from real data: a completed ride, a saved plan, a route (library or curated sample) or a
// month of rides. Pure (no React, no canvas, no network), so it is unit-tested (data.test.ts).
// Honesty rules from CLAUDE.md apply: values that are missing are left out, estimates are labelled as estimates,
// hand-logged rides keep "Manual · unverified", approximate pins get ≈, and legs without a checked road shape are
// marked `road: false` so the poster draws them dotted.
import { routeLegs, type LegShapes } from '../map/geometry.ts'
import { destById, routeById } from '../data/destinations.ts'
import { PLACE_META } from '../data/library/places.ts'
import { bikeName } from '../data/bikes.ts'
import type { Ride, Route } from '../data/types.ts'
import { levelLabel } from '../store.ts'
import { summarize } from '../planner/engine.ts'
import type { LibraryRoute } from '../planner/library.ts'
import type { SavedPlan } from '../planner/types.ts'
import type { LngLat, PosterData, PosterLine, PosterPin, ShowKey, Stat } from './types.ts'

const coordOf = (id: string): LngLat | undefined => { const d = destById(id); return d ? [d.lon, d.lat] : undefined }
const nameOf = (id: string) => destById(id)?.name ?? id
const isApprox = (id: string) => ['anchor', 'region'].includes(PLACE_META[id]?.conf ?? '')

/** "2h 05m", or "45 min" under an hour. */
export function fmtMinutes(min: number) {
  const m = Math.max(0, Math.round(min))
  const h = Math.floor(m / 60)
  return h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`
}
export const fmtKm = (km: number) => `${Math.round(km)} km`
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
export const fmtMonth = (year: number, month: number) => new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function linesFor(seq: string[], shapes: LegShapes | null): PosterLine[] {
  return routeLegs(seq, coordOf, shapes).map((l) => ({ coords: l.coords, road: l.road }))
}

/** One pin per place (a round trip's return to the start is not pinned twice). Start and destination are `end`. */
function pinsFor(seq: string[], destId: string): PosterPin[] {
  const seen = new Set<string>()
  const pins: PosterPin[] = []
  seq.forEach((id, i) => {
    const at = coordOf(id)
    if (!at || seen.has(id)) return
    seen.add(id)
    pins.push({ name: nameOf(id), at, end: i === 0 || id === destId, approx: isApprox(id) })
  })
  return pins
}

const straightNote = (lines: PosterLine[]) => (lines.some((l) => !l.road) ? ' · dotted = straight line, road not mapped' : '')

function routeShape(seq: string[], destId: string, shapes: LegShapes | null) {
  const lines = linesFor(seq, shapes)
  const via = [...new Set(seq.slice(1).filter((id) => id !== destId && id !== seq[0]))].map(nameOf)
  return { lines, pins: pinsFor(seq, destId), via, from: nameOf(seq[0]), title: `${nameOf(seq[0])} → ${nameOf(destId)}`, place: nameOf(destId) }
}

/** A completed ride linked to a curated route; null when the ride has no route to draw. */
export function fromRide(ride: Ride, shapes: LegShapes | null): PosterData | null {
  const route = ride.routeId ? routeById(ride.routeId) : undefined
  if (!route) return null
  const seq = [route.from, ...route.via, route.to]
  const s = routeShape(seq, route.to, shapes)
  return {
    source: 'ride', kicker: 'Completed ride', ...s,
    distance: fmtKm(ride.km),
    time: ride.hours ? fmtMinutes(ride.hours * 60) : undefined,
    date: fmtDate(ride.date),
    bike: bikeName(ride.bikeId),
    stops: s.via.length,
    verification: levelLabel[ride.verification],
    provenance: `Distance and time as logged by the rider${straightNote(s.lines)}`,
    path: `/explore/${route.id}`,
  }
}

/** One of the 1,000 library routes (distances from the routed road matrix). */
export function fromLibraryRoute(r: LibraryRoute, shapes: LegShapes | null): PosterData {
  const seq = [r.city, ...r.stops]
  const s = routeShape(seq, r.stops[r.stops.length - 1], shapes)
  return {
    source: 'route', kicker: 'Planned route', ...s,
    distance: fmtKm(r.km), time: fmtMinutes(r.minutes), stops: s.via.length,
    provenance: `Planned route · road distance (OSRM) · engine time, no traffic${straightNote(s.lines)}`,
    path: `/explore/routes/r/${r.id}`,
  }
}

/** A curated sample route (prototype data: distance and time are estimates). */
export function fromCuratedRoute(r: Route, shapes: LegShapes | null): PosterData {
  const seq = [r.from, ...r.via, r.to]
  const s = routeShape(seq, r.to, shapes)
  return {
    source: 'route', kicker: 'Sample route', ...s,
    distance: `≈${fmtKm(r.km)}`, time: `~${fmtMinutes(r.hours * 60)}`, stops: s.via.length,
    provenance: `Sample route · distance and time are estimates${straightNote(s.lines)}`,
    path: `/explore/${r.id}`,
  }
}

const BASIS: Record<string, string> = {
  routed: 'road distance (OSRM)',
  curated: 'sample-route distance (estimate)',
  estimate: 'straight-line distance (estimate)',
  mixed: 'part road distance, part estimate',
}

/** A plan saved in the AI Ride Planner (saved on this device only, so it has no shareable link). */
export function fromSavedPlan(saved: SavedPlan, shapes: LegShapes | null): PosterData | null {
  const pts = saved.plan.points
  if (pts.length < 2) return null
  const seq = pts.map((p) => p.destId)
  const dest = pts.find((p) => p.kind === 'destination')?.destId ?? seq[seq.length - 1]
  const sum = summarize(saved.plan, saved.prefs)
  const s = routeShape(seq, dest, shapes)
  const estimate = sum.distanceBasis !== 'routed'
  return {
    source: 'plan', kicker: 'Planned route', ...s,
    distance: `${estimate ? '≈' : ''}${fmtKm(sum.km)}`,
    time: `${estimate ? '~' : ''}${fmtMinutes(sum.rideHours * 60)}`,
    stops: s.via.length,
    provenance: `Planned route · ${BASIS[sum.distanceBasis] ?? 'estimate'} · engine time, no traffic${straightNote(s.lines)}`,
  }
}

/** Completed rides in one month (month is 1–12). Rides without a linked route count in the totals but are not drawn. */
export function fromMonth(rides: Ride[], year: number, month: number, shapes: LegShapes | null): PosterData | null {
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  const inMonth = rides.filter((r) => r.completed && r.date.slice(0, 7) === prefix)
  if (!inMonth.length) return null
  const lines: PosterLine[] = []
  const pins: PosterPin[] = []
  const places = new Set<string>()
  let unmapped = 0
  for (const r of inMonth) {
    const route = r.routeId ? routeById(r.routeId) : undefined
    if (!route) { unmapped++; continue }
    lines.push(...linesFor([route.from, ...route.via, route.to], shapes))
    places.add(route.to)
    for (const [id, end] of [[route.to, true], [route.from, false]] as const) {
      const at = coordOf(id)
      const same = pins.find((p) => p.name === nameOf(id))
      if (same) same.end ||= end
      else if (at) pins.push({ name: nameOf(id), at, end, approx: isApprox(id) })
    }
  }
  const km = inMonth.reduce((a, r) => a + r.km, 0)
  const hours = inMonth.reduce((a, r) => a + (r.hours ?? 0), 0)
  const levels = new Set(inMonth.map((r) => r.verification))
  const label = fmtMonth(year, month)
  return {
    source: 'month', kicker: 'My month', title: label, place: label.split(' ')[0], from: '', via: [],
    lines, pins,
    distance: fmtKm(km),
    time: hours && inMonth.every((r) => r.hours) ? fmtMinutes(hours * 60) : undefined,
    rides: inMonth.length,
    places: places.size || undefined,
    verification: levels.size === 1 ? levelLabel[inMonth[0].verification] : levels.has('manual') ? 'Includes Manual · unverified rides' : 'Mixed verification',
    provenance: `${inMonth.length} ride${inMonth.length === 1 ? '' : 's'} logged · distances as logged${unmapped ? ` · ${unmapped} without a route not drawn` : ''}${straightNote(lines)}`,
  }
}

/** The numbers to print, in a fixed order, filtered by the rider's Show toggles. Missing values are skipped. */
export function statsFor(d: PosterData, show: Record<ShowKey, boolean>): Stat[] {
  const out: Stat[] = []
  if (show.distance && d.distance) out.push({ label: 'Distance', value: d.distance })
  if (show.time && d.time) out.push({ label: 'Ride time', value: d.time })
  if (d.rides) out.push({ label: 'Rides', value: String(d.rides) })
  if (show.stops && d.stops !== undefined && d.source !== 'month') out.push({ label: 'Stops', value: String(d.stops) })
  if (d.places) out.push({ label: 'Places', value: String(d.places) })
  if (show.date && d.date) out.push({ label: 'Date', value: d.date })
  if (show.bike && d.bike) out.push({ label: 'Motorcycle', value: shortBike(d.bike) })
  return out
}

/** "Royal Enfield Himalayan 450" → "Himalayan 450" so it fits a stat column. */
export const shortBike = (name: string) => name.replace(/^(Royal Enfield|Triumph|KTM|Honda|Bajaj|Yamaha|Suzuki|Hero|BMW|TVS|Kawasaki|Harley-Davidson|Jawa|Yezdi) /, '')

/** Months (newest first) that have at least one completed ride, as [year, month]. */
export function monthsWithRides(rides: Ride[]): [number, number][] {
  const keys = [...new Set(rides.filter((r) => r.completed).map((r) => r.date.slice(0, 7)))].sort().reverse()
  return keys.map((k) => [Number(k.slice(0, 4)), Number(k.slice(5, 7))] as [number, number])
}

/** File name for a downloaded poster. */
export function posterFileName(title: string, format: string) {
  const slug = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `bikerspot-${slug || 'poster'}-${format}.png`
}
