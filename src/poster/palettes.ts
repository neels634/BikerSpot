// Poster colour themes. Poster colours are artwork, not app chrome, so they are fixed values rather than theme tokens.
import type { Palette, PaletteId } from './types.ts'

export const PALETTES: Palette[] = [
  { id: 'brand', name: 'BikerSpot Tan', bg: '#1c1712', bg2: '#2b2219', ink: '#f6eee3', mute: '#b8a58c', line: '#c08a52', glow: 'rgba(192,138,82,0.38)', contour: 'rgba(246,238,227,0.08)' },
  { id: 'sahyadri', name: 'Sahyadri Green', bg: '#0f2a22', bg2: '#173d31', ink: '#f3efe2', mute: '#9fbfae', line: '#f6c445', glow: 'rgba(246,196,69,0.35)', contour: 'rgba(243,239,226,0.10)' },
  { id: 'monsoon', name: 'Monsoon Blue', bg: '#0d1b2e', bg2: '#16304f', ink: '#eef4fb', mute: '#93abc8', line: '#5fd4ff', glow: 'rgba(95,212,255,0.35)', contour: 'rgba(238,244,251,0.09)' },
  { id: 'sunset', name: 'Ghat Sunset', bg: '#3a1424', bg2: '#7a2a2f', ink: '#fff1e2', mute: '#f0b9a0', line: '#ffb648', glow: 'rgba(255,182,72,0.38)', contour: 'rgba(255,241,226,0.10)' },
  { id: 'royal', name: 'Black & Gold', bg: '#0b0b0c', bg2: '#19181a', ink: '#f4ead5', mute: '#a39c8c', line: '#d9a441', glow: 'rgba(217,164,65,0.32)', contour: 'rgba(244,234,213,0.07)' },
  { id: 'paper', name: 'Paper Mono', bg: '#f1ece1', bg2: '#e6dfd0', ink: '#16150f', mute: '#77705f', line: '#16150f', glow: 'rgba(22,21,15,0.10)', contour: 'rgba(22,21,15,0.09)' },
]

export const paletteById = (id: string) => PALETTES.find((p) => p.id === id) ?? PALETTES[0]

/** "#rrggbb" → [r, g, b], or null for anything else. */
export function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** A palette with the rider's own accent colour for the route line and highlights. Invalid colours keep the palette as is. */
export function withAccent(p: Palette, hex?: string): Palette {
  const rgb = hex ? parseHex(hex) : null
  if (!rgb) return p
  const line = `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`
  return { ...p, line, glow: `rgba(${rgb.join(',')},0.35)` }
}

/** Whether a colour is light (so text drawn on it should be dark). */
export function isLight(hex: string) {
  const rgb = parseHex(hex)
  if (!rgb) return false
  const [r, g, b] = rgb.map((c) => c / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6
}

/** Mixes two "#rrggbb" colours (t = 0 → a, 1 → b). */
export function mix(a: string, b: string, t: number) {
  const x = parseHex(a), y = parseHex(b)
  if (!x || !y) return a
  return `#${x.map((c, i) => Math.round(c + (y[i] - c) * t).toString(16).padStart(2, '0')).join('')}`
}

export const PALETTE_IDS = PALETTES.map((p) => p.id) as PaletteId[]
