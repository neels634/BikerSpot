// Pure helpers for the real road map: polyline decoding, which line to draw for each leg, and map style selection.
// No browser or MapLibre imports, so it is unit-tested (geometry.test.ts).

export type LngLat = [number, number]

/** Decodes a Google-encoded polyline (precision 5, as written by scripts/route-library/shapes.py) to [lon, lat] pairs. */
export function decodePolyline(s: string, precision = 5): LngLat[] {
  const f = 10 ** precision
  const out: LngLat[] = []
  let i = 0
  let lat = 0
  let lon = 0
  while (i < s.length) {
    for (let which = 0; which < 2; which++) {
      let shift = 0
      let result = 0
      let b: number
      do {
        if (i >= s.length) throw new Error('Truncated polyline')
        b = s.charCodeAt(i++) - 63
        result |= (b & 0x1f) << shift
        shift += 5
      } while (b >= 0x20)
      const d = result & 1 ? ~(result >> 1) : result >> 1
      if (which === 0) lat += d
      else lon += d
    }
    out.push([lon / f, lat / f])
  }
  return out
}

/** The shipped road shapes: "a>b" → encoded polyline, for legs whose road was checked for two-wheelers. */
export interface LegShapes { legs: Record<string, string> }

export interface RouteLeg {
  from: string
  to: string
  coords: LngLat[]
  /** true: the actual road (OpenStreetMap, checked for roads closed to two-wheelers); false: straight line, road unknown. */
  road: boolean
  /** Second time this pair is ridden (the way back on a round trip): drawn dashed so both directions stay visible. */
  isReturn: boolean
}

/**
 * One line per leg between consecutive stops. Uses the shipped road shape when there is one (reversed for the
 * opposite direction); otherwise a straight line marked `road: false`, so the map can label it honestly.
 */
export function routeLegs(destIds: string[], coordOf: (id: string) => LngLat | undefined, shapes: LegShapes | null): RouteLeg[] {
  const legs: RouteLeg[] = []
  const seen = new Set<string>()
  for (let i = 0; i < destIds.length - 1; i++) {
    const from = destIds[i]
    const to = destIds[i + 1]
    if (from === to) continue
    const a = coordOf(from)
    const b = coordOf(to)
    if (!a || !b) continue
    const fwd = shapes?.legs[`${from}>${to}`]
    const rev = fwd ? undefined : shapes?.legs[`${to}>${from}`]
    let coords: LngLat[] | null = null
    try {
      if (fwd) coords = decodePolyline(fwd)
      else if (rev) coords = decodePolyline(rev).reverse()
    } catch {
      coords = null // a damaged shape falls back to the straight line rather than breaking the map
    }
    const isReturn = seen.has(`${to}>${from}`)
    seen.add(`${from}>${to}`)
    legs.push(coords && coords.length >= 2 ? { from, to, coords, road: true, isReturn } : { from, to, coords: [a, b], road: false, isReturn })
  }
  return legs
}

/** [west, south, east, north] around every coordinate given, or null for none. */
export function boundsOf(coords: LngLat[]): [number, number, number, number] | null {
  if (!coords.length) return null
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  for (const [x, y] of coords) {
    if (x < w) w = x
    if (x > e) e = x
    if (y < s) s = y
    if (y > n) n = y
  }
  return [w, s, e, n]
}

export interface MapStyleEnv {
  VITE_MAPTILER_KEY?: string
  VITE_MAPTILER_STYLE_LIGHT?: string
  VITE_MAPTILER_STYLE_DARK?: string
  VITE_MAP_STYLE_LIGHT?: string
  VITE_MAP_STYLE_DARK?: string
}

/**
 * Style URLs for light and dark mode, or null when no map provider is configured (the app then keeps the schematic
 * map). Explicit style URLs win; otherwise a MapTiler key builds MapTiler URLs. Dark falls back to light.
 */
export function mapStyles(env: MapStyleEnv): { light: string; dark: string } | null {
  const clean = (v?: string) => (v ?? '').trim()
  let light = clean(env.VITE_MAP_STYLE_LIGHT)
  let dark = clean(env.VITE_MAP_STYLE_DARK)
  const key = clean(env.VITE_MAPTILER_KEY)
  if (!light && key) {
    const style = (id: string) => `https://api.maptiler.com/maps/${encodeURIComponent(id)}/style.json?key=${encodeURIComponent(key)}`
    light = style(clean(env.VITE_MAPTILER_STYLE_LIGHT) || 'streets-v2')
    dark = dark || style(clean(env.VITE_MAPTILER_STYLE_DARK) || 'streets-v2-dark')
  }
  if (!/^https:\/\//.test(light)) return null
  return { light, dark: /^https:\/\//.test(dark) ? dark : light }
}
