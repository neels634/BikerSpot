// "Tours for you" on Home: a small, varied pick from the 1,000-route library. Pure logic, and it only imports
// types, so the ~500 KB route data stays in its own chunk until the caller loads it.
import type { LibraryRoute } from './library.ts'

export const TOUR_CITIES = ['pune', 'mumbai', 'nashik'] as const
export type TourCity = (typeof TOUR_CITIES)[number]

/** Small deterministic PRNG so the same seed (e.g. today's date) gives the same picks all day. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const destinationOf = (r: LibraryRoute) => r.stops[r.stops.length - 1]

/**
 * Picks `count` routes with different destinations. Without a city it alternates Pune, Mumbai and Nashik so
 * every start city is represented. Destinations with a photo come first; the seed shuffles within that.
 */
export function pickTours(routes: LibraryRoute[], opts: { count: number; seed: number; city?: string; hasPhoto?: (destId: string) => boolean }): LibraryRoute[] {
  const rand = rng(opts.seed)
  const photo = (r: LibraryRoute) => (opts.hasPhoto?.(destinationOf(r)) ? 0 : 1)
  const shuffled = routes
    .map((r) => ({ r, k: rand() }))
    .sort((a, b) => photo(a.r) - photo(b.r) || a.k - b.k)
    .map((x) => x.r)

  const cities: string[] = opts.city ? [opts.city] : [...TOUR_CITIES]
  const queues = cities.map((c) => shuffled.filter((r) => r.city === c))
  const seen = new Set<string>()
  const picked: LibraryRoute[] = []
  // Round-robin across cities, skipping destinations already shown.
  while (picked.length < opts.count && queues.some((q) => q.length)) {
    for (const q of queues) {
      if (picked.length >= opts.count) break
      while (q.length) {
        const r = q.shift()!
        if (seen.has(destinationOf(r))) continue
        seen.add(destinationOf(r))
        picked.push(r)
        break
      }
    }
  }
  return picked
}

/** Changes once a day (local time), so Home shows fresh tours daily but stays stable while browsing. */
export const daySeed = (now = new Date()) => now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate()
