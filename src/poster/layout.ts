// Pure layout maths for posters: fitting the route into a box and placing stop labels without overlaps.
// No canvas here (text widths are passed in), so it is unit-tested (layout.test.ts).
import type { LngLat, PosterLine, PosterPin } from './types.ts'

export interface Box { x: number; y: number; w: number; h: number }
export type Project = (p: LngLat) => [number, number]

/**
 * Projects lon/lat into `box` (minus `pad`), keeping the aspect ratio (simple equirectangular with a cos(latitude)
 * correction, fine at city-to-hill-station scale). Very short routes are given a minimum span so they don't blow up.
 */
export function makeProjector(lines: PosterLine[], pins: PosterPin[], box: Box, pad: number): Project {
  const pts = [...lines.flatMap((l) => l.coords), ...pins.map((p) => p.at)]
  if (!pts.length) return () => [box.x + box.w / 2, box.y + box.h / 2]
  const lat0 = pts.reduce((a, p) => a + p[1], 0) / pts.length
  const k0 = Math.cos((lat0 * Math.PI) / 180)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const [lon, lat] of pts) {
    const x = lon * k0, y = -lat
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  const min = 0.05 // degrees, about 5 km
  if (x1 - x0 < min) { const c = (x0 + x1) / 2; x0 = c - min / 2; x1 = c + min / 2 }
  if (y1 - y0 < min) { const c = (y0 + y1) / 2; y0 = c - min / 2; y1 = c + min / 2 }
  const iw = Math.max(1, box.w - pad * 2), ih = Math.max(1, box.h - pad * 2)
  const k = Math.min(iw / (x1 - x0), ih / (y1 - y0))
  const ox = box.x + (box.w - (x1 - x0) * k) / 2
  const oy = box.y + (box.h - (y1 - y0) * k) / 2
  return ([lon, lat]) => [ox + (lon * k0 - x0) * k, oy + (-lat - y0) * k]
}

export interface LabelInput { x: number; y: number; r: number; width: number; height: number; end: boolean }
export interface LabelPlacement { x: number; y: number; align: 'left' | 'right' | 'center' }
type Rect = [number, number, number, number]

const overlaps = (a: Rect, b: Rect) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3])

/**
 * Picks a spot for each label around its pin (right, left, diagonals, above, below) that stays inside `bounds` and
 * overlaps neither another label nor any pin. Start/destination labels are placed first; a via-stop label that
 * cannot fit is dropped (null). Returned x/y is the text anchor (baseline) for the given alignment.
 */
export function placeLabels(items: LabelInput[], bounds: Box): (LabelPlacement | null)[] {
  const taken: Rect[] = items.map((p) => [p.x - p.r - 3, p.y - p.r - 3, p.x + p.r + 3, p.y + p.r + 3])
  const order = items.map((_, i) => i).sort((a, b) => Number(items[b].end) - Number(items[a].end))
  const out: (LabelPlacement | null)[] = items.map(() => null)
  for (const i of order) {
    const { x, y, r, width: tw, height: th } = items[i]
    const d = r + 10
    const cands: [number, number, LabelPlacement['align']][] = [
      [d, th * 0.35, 'left'], [-d, th * 0.35, 'right'], [d, -d * 0.6, 'left'], [-d, -d * 0.6, 'right'],
      [d, d + th * 0.5, 'left'], [-d, d + th * 0.5, 'right'], [0, -d - 2, 'center'], [0, d + th, 'center'],
    ]
    for (const [dx, dy, align] of cands) {
      const lx = align === 'left' ? x + dx : align === 'right' ? x + dx - tw : x - tw / 2
      const rect: Rect = [lx - 4, y + dy - th, lx + tw + 4, y + dy + th * 0.3]
      const inside = rect[0] >= bounds.x && rect[2] <= bounds.x + bounds.w && rect[1] >= bounds.y && rect[3] <= bounds.y + bounds.h
      if (!inside || taken.some((t) => overlaps(rect, t))) continue
      taken.push(rect)
      out[i] = { x: x + dx, y: y + dy, align }
      break
    }
  }
  return out
}

/** Logical canvas size for each format. Width is always 1080 so designs share one set of measurements. */
export const FORMAT_SIZE: Record<string, [number, number]> = { story: [1080, 1920], portrait: [1080, 1350], square: [1080, 1080], a4: [1080, 1527] }
/** Export width in pixels (A4 is exported at 300 dpi). */
export const EXPORT_WIDTH: Record<string, number> = { story: 1080, portrait: 1080, square: 1080, a4: 2480 }
