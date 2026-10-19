// Draws posters on a canvas. Every design works on a 1080-wide logical canvas whose height depends on the format
// (layout.ts FORMAT_SIZE); renderPoster scales it to the export size. What is drawn comes only from PosterData
// (real ride/route numbers) and the rider's options; photos are the rider's own, and when a photo design has none an
// illustrated placeholder is drawn instead. Poster colours are artwork, so they don't use the app's theme tokens.
import qrcode from 'qrcode-generator'
import { shortBike, statsFor } from './data'
import { EXPORT_WIDTH, FORMAT_SIZE, makeProjector, placeLabels, type Box } from './layout'
import { isLight, mix } from './palettes'
import type { DesignId, Palette, PosterData, PosterOptions, Stat } from './types'

export interface PosterImage { img: CanvasImageSource; w: number; h: number }
type Ctx = CanvasRenderingContext2D
interface Env { ctx: Ctx; w: number; h: number; d: PosterData; o: PosterOptions; P: Palette; photos: PosterImage[] }

const BARLOW = '"Barlow Condensed", "Inter", sans-serif'
const SERIF = '"DM Serif Display", Georgia, serif'
const MONO = '"Space Mono", ui-monospace, monospace'
const SANS = 'Inter, system-ui, sans-serif'

/** Fonts the designs use; resolves when they are ready (or failed, in which case fallbacks are used). */
export async function loadPosterFonts() {
  if (typeof document === 'undefined' || !document.fonts) return
  await Promise.all([`800 80px ${BARLOW}`, `400 80px ${SERIF}`, `700 40px ${MONO}`, `700 40px ${SANS}`, `500 40px ${SANS}`].map((f) => document.fonts.load(f).catch(() => [])))
}

/* ------------------------------------------------------------------ text */

interface TextOpts { size: number; weight?: number; font?: string; color: string; align?: CanvasTextAlign; track?: number; max?: number; shadow?: boolean }
function setSpacing(ctx: Ctx, px: number) { if ('letterSpacing' in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${px}px` }
function txt(ctx: Ctx, s: string, x: number, y: number, o: TextOpts) {
  if (!s) return 0
  let size = o.size
  const font = (sz: number) => `${o.weight ?? 700} ${sz}px ${o.font ?? SANS}`
  ctx.font = font(size)
  setSpacing(ctx, o.track ?? 0)
  if (o.max) while (ctx.measureText(s).width > o.max && size > 12) { size -= 2; ctx.font = font(size) }
  ctx.fillStyle = o.color
  ctx.textAlign = o.align ?? 'left'
  if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = o.size * 0.35 }
  ctx.fillText(s, x, y)
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0
  const width = ctx.measureText(s).width
  setSpacing(ctx, 0)
  return width
}
function measure(ctx: Ctx, s: string, size: number, weight = 700, font = SANS, track = 0) {
  ctx.font = `${weight} ${size}px ${font}`
  setSpacing(ctx, track)
  const m = ctx.measureText(s).width
  setSpacing(ctx, 0)
  return m
}

/** BIKERSPOT word mark, with the rider's @username under it when shown. */
function brand(e: Env, x: number, y: number, ink: string, accent: string, align: 'left' | 'right' | 'center' = 'left', size = 30) {
  const { ctx, o } = e
  const a = measure(ctx, 'BIKER', size, 800, BARLOW, 3), b = measure(ctx, 'SPOT', size, 800, BARLOW, 3)
  const x0 = align === 'center' ? x - (a + b) / 2 : align === 'right' ? x - a - b : x
  const shadow = ink === '#ffffff' // white mark sits on a photo
  txt(ctx, 'BIKER', x0, y, { size, weight: 800, font: BARLOW, color: ink, track: 3, shadow })
  txt(ctx, 'SPOT', x0 + a, y, { size, weight: 800, font: BARLOW, color: accent, track: 3, shadow })
  if (o.show.username && o.username) txt(ctx, `@${o.username}`, align === 'left' ? x0 : x, y + size * 0.85, { size: Math.round(size * 0.62), weight: 600, color: ink, align, shadow })
}

/** Verification (rides) and data provenance, always printed small at the bottom. */
function footer(e: Env, x: number, y: number, color: string, align: CanvasTextAlign = 'left', max?: number) {
  const { d, o } = e
  const parts = [o.show.verification ? d.verification : undefined, d.provenance].filter(Boolean)
  txt(e.ctx, parts.join(' · '), x, y, { size: 17, weight: 500, color, align, max: max ?? e.w - 140 })
}

const headline = (e: Env, fallback: string) => e.o.title.trim() || fallback
const tagline = (e: Env, fallback: string) => e.o.caption.trim() || fallback
function subtitle(d: PosterData) {
  if (d.source === 'month') return [d.rides ? `${d.rides} ride${d.rides === 1 ? '' : 's'}` : '', d.places ? `${d.places} place${d.places === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')
  const via = d.via.length ? ` via ${d.via.length > 2 ? `${d.via.slice(0, 2).join(', ')} +${d.via.length - 2}` : d.via.join(' & ')}` : ''
  return `from ${d.from}${via}`
}
const kicker = (e: Env) => e.d.kicker.toUpperCase()

/* ------------------------------------------------------------------ shapes */

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

const contourCache = new Map<string, Path2D>()

/** Deterministic value noise → decorative contour pattern (marching squares). A pattern only: not real terrain. */
function contours(ctx: Ctx, box: Box, color: string, seed: number) {
  const step = 6, scale = 260, levels = 13
  const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + seed) * 43758.5453; return s - Math.floor(s) }
  const sm = (t: number) => t * t * (3 - 2 * t)
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1)
    return a + (b - a) * sm(xf) + (c - a) * sm(yf) + (a - b - c + d) * sm(xf) * sm(yf)
  }
  const key = `${box.x},${box.y},${box.w},${box.h},${seed}`
  let path = contourCache.get(key)
  if (!path) {
    path = new Path2D()
    const cols = Math.ceil(box.w / step) + 1, rows = Math.ceil(box.h / step) + 1
    const v = new Float32Array(cols * rows)
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = i * step, y = j * step
      v[j * cols + i] = noise(x / scale, y / scale) * 0.65 + noise(x / (scale / 2.3), y / (scale / 2.3)) * 0.35
    }
    const S: Record<number, number[]> = { 1: [3, 2], 2: [2, 1], 3: [3, 1], 4: [0, 1], 5: [3, 0, 2, 1], 6: [0, 2], 7: [3, 0], 8: [3, 0], 9: [0, 2], 10: [0, 1, 3, 2], 11: [0, 1], 12: [3, 1], 13: [2, 1], 14: [3, 2] }
    for (let l = 1; l < levels; l++) {
      const t = l / levels
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = v[j * cols + i] > t, b = v[j * cols + i + 1] > t, c = v[(j + 1) * cols + i + 1] > t, d = v[(j + 1) * cols + i] > t
        const idx = (a ? 8 : 0) | (b ? 4 : 0) | (c ? 2 : 0) | (d ? 1 : 0)
        if (idx === 0 || idx === 15) continue
        const x = box.x + i * step, y = box.y + j * step
        const P = [[x + step / 2, y], [x + step, y + step / 2], [x + step / 2, y + step], [x, y + step / 2]]
        const seg = S[idx]
        for (let k = 0; k < seg.length; k += 2) { path.moveTo(P[seg[k]][0], P[seg[k]][1]); path.lineTo(P[seg[k + 1]][0], P[seg[k + 1]][1]) }
      }
    }
    if (contourCache.size > 24) contourCache.clear()
    contourCache.set(key, path)
  }
  ctx.save()
  ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip()
  ctx.strokeStyle = color; ctx.lineWidth = 1.6
  ctx.stroke(path)
  ctx.restore()
}

/** The rider's photo cropped to fill `box`, or an illustrated sky-and-ghats placeholder when there is none. */
function photo(e: Env, index: number, box: Box, fx = 0.5, fy = 0.5) {
  const { ctx, P } = e
  const p = e.photos[index] ?? null
  ctx.save()
  ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip()
  if (p) {
    const k = Math.max(box.w / p.w, box.h / p.h)
    ctx.drawImage(p.img, box.x + (box.w - p.w * k) * fx, box.y + (box.h - p.h * k) * fy, p.w * k, p.h * k)
  } else {
    const dark = isLight(P.bg) ? P.ink : P.bg
    const g = ctx.createLinearGradient(0, box.y, 0, box.y + box.h)
    g.addColorStop(0, mix(dark, P.line, 0.25))
    g.addColorStop(0.6, mix(P.line, '#ffffff', 0.25))
    g.addColorStop(1, mix(P.line, '#ffffff', 0.55))
    ctx.fillStyle = g
    ctx.fillRect(box.x, box.y, box.w, box.h)
    ;[0.5, 0.66, 0.82].forEach((base, li) => {
      ctx.beginPath()
      ctx.moveTo(box.x, box.y + box.h)
      for (let i = 0; i <= 24; i++) ctx.lineTo(box.x + (box.w / 24) * i, box.y + box.h * (base - 0.07 * Math.abs(Math.sin(i * 0.9 + li * 2.1)) - 0.03 * Math.sin(i * 2.7 + li)))
      ctx.lineTo(box.x + box.w, box.y + box.h)
      ctx.closePath()
      ctx.fillStyle = mix(dark, P.line, 0.35 - li * 0.15)
      ctx.fill()
    })
  }
  ctx.restore()
}

interface RouteStyle {
  color: string; width: number; dot: number; bg: string
  glow?: string; gradient?: [string, string]
  labels?: { font: string; size: number; color: string; halo?: string; upper?: boolean }
  stopFill?: string
}

/** Road lines (solid) and straight-line legs (dotted), pins, and non-overlapping labels; ≈ marks approximate pins. */
function route(e: Env, box: Box, pad: number, s: RouteStyle) {
  const { ctx, d } = e
  const proj = makeProjector(d.lines, d.pins, box, pad)
  const paths = d.lines.map((l) => {
    const p = new Path2D()
    l.coords.forEach((c, i) => { const [x, y] = proj(c); if (i) p.lineTo(x, y); else p.moveTo(x, y) })
    return { p, road: l.road }
  })
  let stroke: string | CanvasGradient = s.color
  if (s.gradient) {
    const g = ctx.createLinearGradient(box.x, box.y + box.h, box.x + box.w, box.y)
    g.addColorStop(0, s.gradient[0]); g.addColorStop(1, s.gradient[1])
    stroke = g
  }
  ctx.save()
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  if (s.glow) {
    ctx.shadowColor = s.glow; ctx.shadowBlur = 28; ctx.strokeStyle = s.glow; ctx.lineWidth = s.width * 3
    for (const { p } of paths) ctx.stroke(p)
    ctx.shadowBlur = 0
  }
  ctx.strokeStyle = stroke
  for (const { p, road } of paths) {
    ctx.lineWidth = road ? s.width : Math.max(2, s.width * 0.6)
    ctx.setLineDash(road ? [] : [s.width * 0.2, s.width * 2.2])
    ctx.stroke(p)
  }
  ctx.restore()
  const pts = d.pins.map((p) => proj(p.at))
  d.pins.forEach((p, i) => {
    const [x, y] = pts[i]
    const r = p.end ? s.dot : s.dot * 0.62
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = p.end ? (typeof stroke === 'string' ? stroke : s.color) : s.stopFill ?? s.bg
    ctx.fill()
    ctx.lineWidth = s.dot * 0.45; ctx.strokeStyle = p.end ? s.bg : s.color; ctx.stroke()
  })
  if (!s.labels) return
  const L = s.labels
  const names = d.pins.map((p) => `${p.approx ? '≈ ' : ''}${L.upper ? p.name.toUpperCase() : p.name}`)
  const sizes = d.pins.map((p) => (p.end ? L.size : Math.round(L.size * 0.82)))
  const placed = placeLabels(d.pins.map((p, i) => ({ x: pts[i][0], y: pts[i][1], r: p.end ? s.dot : s.dot * 0.62, width: measure(ctx, names[i], sizes[i], 700, L.font), height: sizes[i], end: p.end })), { x: box.x - 10, y: box.y - 10, w: box.w + 20, h: box.h + 20 })
  placed.forEach((pl, i) => {
    if (!pl) return
    ctx.font = `700 ${sizes[i]}px ${L.font}`
    ctx.textAlign = pl.align
    if (L.halo) { ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.strokeStyle = L.halo; ctx.strokeText(names[i], pl.x, pl.y) }
    ctx.fillStyle = L.color
    ctx.fillText(names[i], pl.x, pl.y)
  })
}

/** Stats in equal columns: small label, big value. */
function statsRow(e: Env, stats: Stat[], x: number, y: number, width: number, o: { label: string; value: string; size: number; labelFont?: string; valueFont?: string; align?: CanvasTextAlign }) {
  if (!stats.length) return
  const col = width / stats.length
  stats.forEach((s, i) => {
    const cx = o.align === 'center' ? x + col * i + col / 2 : x + col * i
    txt(e.ctx, s.label.toUpperCase(), cx, y, { size: 19, weight: 600, font: o.labelFont, color: o.label, track: 3, align: o.align, max: col - 18 })
    txt(e.ctx, s.value, cx, y + o.size + 8, { size: o.size, weight: 800, font: o.valueFont ?? BARLOW, color: o.value, align: o.align, max: col - 18 })
  })
}

/** QR code to the route page, on a light card so it scans on any background. */
function qr(e: Env, x: number, y: number, size: number) {
  const url = e.o.show.qr ? e.o.qrUrl : undefined
  if (!url) return false
  const q = qrcode(0, 'M')
  q.addData(url)
  q.make()
  const n = q.getModuleCount()
  const { ctx } = e
  ctx.save()
  rr(ctx, x, y, size, size, size * 0.08)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  const quiet = size * 0.08, cell = (size - quiet * 2) / n
  ctx.fillStyle = '#111111'
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect(x + quiet + c * cell, y + quiet + r * cell, Math.ceil(cell), Math.ceil(cell))
  ctx.restore()
  return true
}
const wantsQr = (e: Env) => Boolean(e.o.show.qr && e.o.qrUrl)

/** Distance and ride time only: for designs that print values in one line without their labels. */
const valueStats = (e: Env) => statsFor(e.d, e.o.show).filter((s) => s.label === 'Distance' || s.label === 'Ride time')

/* ------------------------------------------------------------------ designs */

const DESIGNS: Record<DesignId, (e: Env) => void> = {
  // Rider hero: the rider's photo, title on top, road line and stats in a panel below.
  hero(e) {
    const { ctx, w, h, P } = e
    const panel = Math.min(320, h * 0.26)
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h)
    photo(e, 0, { x: 0, y: 0, w, h: h - panel }, 0.15, 0.9)
    const g = ctx.createLinearGradient(0, 0, 0, h - panel)
    g.addColorStop(0, 'rgba(0,0,0,0.72)'); g.addColorStop(0.32, 'rgba(0,0,0,0)'); g.addColorStop(0.82, 'rgba(0,0,0,0)'); g.addColorStop(1, P.bg)
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h - panel)
    txt(ctx, [kicker(e), e.o.show.date ? e.d.date?.toUpperCase() : ''].filter(Boolean).join(' · '), 70, 100, { size: 22, weight: 700, color: mix(P.line, '#ffffff', 0.35), track: 6, max: w - 420, shadow: true })
    txt(ctx, headline(e, e.d.title).toUpperCase(), 70, 190, { size: 92, weight: 800, font: BARLOW, color: '#ffffff', max: w - 140, shadow: true })
    brand(e, w - 70, 100, '#ffffff', P.line, 'right', 30)
    const cy = h - panel
    route(e, { x: 70, y: cy + 10, w: 240, h: panel - 70 }, 14, { color: P.line, glow: P.glow, width: 6, dot: 10, bg: P.bg })
    const q = wantsQr(e)
    const stats = statsFor(e.d, { ...e.o.show, date: false }).slice(0, q ? 2 : 3)
    statsRow(e, stats, 350, cy + panel * 0.36, (q ? w - 260 : w - 70) - 350, { label: P.mute, value: P.ink, size: 54 })
    if (q) qr(e, w - 70 - 150, cy + panel * 0.16, 150)
    footer(e, 70, h - 28, P.mute)
  },

  // Golden hour: full-bleed photo, big serif tagline, route in a round badge.
  golden(e) {
    const { ctx, w, h, P, d } = e
    photo(e, 0, { x: 0, y: 0, w, h })
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, 'rgba(10,6,2,0.25)'); g.addColorStop(0.5, 'rgba(10,6,2,0)'); g.addColorStop(1, 'rgba(10,6,2,0.88)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    const cx = w - 175, cy = 185, r = 120
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(15,10,5,0.55)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = P.line; ctx.stroke(); ctx.clip()
    route(e, { x: cx - r * 0.72, y: cy - r * 0.72, w: r * 1.44, h: r * 1.44 }, 4, { color: P.line, width: 5, dot: 8, bg: '#1a120a' })
    ctx.restore()
    if (wantsQr(e)) qr(e, 70, 70, 150)
    const stats = valueStats(e)
    txt(ctx, tagline(e, headline(e, d.place)), w / 2, h - 300, { size: 112, weight: 400, font: SERIF, color: '#fff6e8', align: 'center', max: w - 120, shadow: true })
    txt(ctx, [d.title, ...stats.map((s) => s.value)].join(' · ').toUpperCase(), w / 2, h - 225, { size: 32, weight: 800, font: BARLOW, color: mix(P.line, '#ffffff', 0.35), align: 'center', track: 3, max: w - 120 })
    if (e.o.show.date && d.date) txt(ctx, d.date, w / 2, h - 182, { size: 24, weight: 600, color: 'rgba(255,246,232,0.8)', align: 'center' })
    brand(e, w / 2, h - 120, '#fff6e8', P.line, 'center', 32)
    footer(e, w / 2, h - 34, 'rgba(255,246,232,0.7)', 'center')
  },

  // Split: photo on top, palette panel with headline, stats and road line below.
  split(e) {
    const { ctx, w, h, P, d } = e
    const ph = Math.round(h * 0.5)
    photo(e, 0, { x: 0, y: 0, w, h: ph }, 0.5, 0.6)
    ctx.fillStyle = P.bg; ctx.fillRect(0, ph, w, h - ph)
    contours(ctx, { x: 0, y: ph, w, h: h - ph }, P.contour, 5)
    ctx.fillStyle = P.line; ctx.fillRect(0, ph - 6, w, 12)
    const g = ctx.createLinearGradient(0, 0, 0, 220); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, 220)
    txt(ctx, tagline(e, kicker(e)).toUpperCase(), 70, 100, { size: 24, weight: 700, color: '#ffffff', track: 8, max: w - 420, shadow: true })
    brand(e, w - 70, 100, '#ffffff', P.line, 'right', 30)
    route(e, { x: w * 0.52, y: ph + 40, w: w * 0.48 - 60, h: h - ph - 110 }, 30, { color: P.line, glow: P.glow, width: 7, dot: 12, bg: P.bg })
    txt(ctx, headline(e, d.place).toUpperCase(), 70, ph + 125, { size: 82, weight: 800, font: BARLOW, color: P.ink, max: w * 0.46 })
    txt(ctx, subtitle(d), 70, ph + 175, { size: 26, weight: 500, color: P.mute, max: w * 0.44 })
    const stats = statsFor(d, e.o.show).slice(0, 3)
    const room = h - ph - 280
    const rowH = Math.min(130, room / Math.max(1, stats.length))
    const size = Math.min(64, rowH * 0.5)
    stats.forEach((s, i) => {
      const y = ph + 250 + i * rowH
      txt(ctx, s.label.toUpperCase(), 70, y, { size: 19, weight: 600, color: P.mute, track: 4 })
      txt(ctx, s.value, 70, y + size + 6, { size, weight: 800, font: BARLOW, color: P.ink, max: w * 0.44 })
    })
    if (wantsQr(e)) qr(e, w - 70 - 130, h - 80 - 130, 130)
    footer(e, 70, h - 30, P.mute)
  },

  // My bike: the rider's bike photo large, its name, and the ride below.
  garage(e) {
    const { ctx, w, h, P, d, o } = e
    const light = isLight(P.bg) ? P.bg : '#f4f2ee'
    const ink = isLight(P.bg) ? P.ink : '#151515'
    const accent = isLight(P.line) ? '#b8352a' : P.line === '#16150f' ? '#b8352a' : P.line
    ctx.fillStyle = light; ctx.fillRect(0, 0, w, h)
    txt(ctx, tagline(e, 'MY RIDE').toUpperCase(), 70, 110, { size: 24, weight: 700, color: accent, track: 8, max: w - 420 })
    brand(e, w - 70, 110, ink, accent, 'right', 30)
    const bikeTitle = o.bike?.title ?? d.bike ?? 'My motorcycle'
    txt(ctx, bikeTitle, 70, 200, { size: 92, weight: 400, font: SERIF, color: ink, max: w - 140 })
    if (o.bike?.model) txt(ctx, o.bike.model, 70, 250, { size: 30, weight: 600, color: mix(ink, light, 0.45), max: w - 140 })
    const ih = Math.round(Math.min(680, h * 0.42))
    const p = e.photos[0]
    if (p) {
      const k = Math.min((w - 60) / p.w, ih / p.h)
      ctx.save(); ctx.globalCompositeOperation = 'multiply'
      ctx.drawImage(p.img, (w - p.w * k) / 2, 285 + (ih - p.h * k) / 2, p.w * k, p.h * k)
      ctx.restore()
    } else {
      ctx.save(); rr(ctx, 70, 285, w - 140, ih, 28); ctx.clip(); photo(e, 0, { x: 70, y: 285, w: w - 140, h: ih }); ctx.restore()
    }
    const y0 = 285 + ih + 24
    ctx.fillStyle = ink; ctx.fillRect(70, y0, w - 140, 3)
    const box = { x: 70, y: y0 + 30, w: 300, h: h - y0 - 100 }
    rr(ctx, box.x, box.y, box.w, box.h, 20); ctx.fillStyle = mix(light, ink, 0.07); ctx.fill()
    route(e, box, 24, { color: accent, width: 6, dot: 11, bg: mix(light, ink, 0.07) })
    const q = wantsQr(e)
    txt(ctx, headline(e, d.title), 410, y0 + 80, { size: 44, weight: 800, color: ink, max: (q ? w - 240 : w - 70) - 410 })
    const stats = statsFor(d, { ...o.show, bike: false }).slice(0, 2)
    statsRow(e, stats, 410, y0 + 140, (q ? w - 240 : w - 70) - 410, { label: mix(ink, light, 0.45), value: ink, size: 60 })
    if (q) qr(e, w - 70 - 140, y0 + 50, 140)
    footer(e, w - 70, h - 34, mix(ink, light, 0.5), 'right', w - 140)
  },

  // Ride album: up to three ride photos as polaroids, the road line and stats below.
  album(e) {
    const { ctx, w, h, P, d } = e
    const paper = isLight(P.bg) ? P.bg : '#efe9dd'
    const ink = '#1d1a14'
    const accent = isLight(P.line) || P.line === '#16150f' ? '#b8352a' : P.line
    ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h)
    contours(ctx, { x: 0, y: 0, w, h }, 'rgba(60,50,30,0.07)', 9)
    brand(e, w - 70, 76, ink, accent, 'right', 30)
    const n = Math.max(1, Math.min(3, e.photos.length))
    const bottom = Math.min(360, h * 0.3)
    const pol = (i: number, x: number, y: number, s: number, rot: number, cap: string) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
      ctx.shadowColor = 'rgba(0,0,0,0.28)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-s / 2, -s / 2, s, s * 1.18)
      ctx.shadowColor = 'transparent'
      photo(e, i, { x: -s / 2 + 18, y: -s / 2 + 18, w: s - 36, h: s - 36 })
      txt(ctx, cap, 0, s / 2 + s * 0.12, { size: 30, weight: 400, font: SERIF, color: '#333333', align: 'center', max: s - 40 })
      ctx.restore()
    }
    const top = 110
    const by = h - bottom - 40
    // The collage is centred in the space above the route block; the front card never runs into it.
    const place = (s: number, rows: boolean) => {
      const frontY = rows ? s * 1.25 : s * 0.55
      const off = Math.max(0, (by - 40 - top - frontY - s * 0.68) / 2)
      return { back: top + off, front: Math.min(by - 40 - s * 0.68, top + off + frontY) }
    }
    if (n === 1) {
      const s = Math.min(560, (by - top - 60) / 1.2)
      pol(0, w / 2, place(s, false).front, s, -0.02, d.place)
    } else if (n === 2) {
      const s = Math.min(440, (by - top - 40) / 1.45)
      const y = place(s, true)
      pol(0, w * 0.33, y.back + s * 0.52, s, -0.06, '')
      pol(1, w * 0.66, y.front, s, 0.05, d.place)
    } else {
      const s = Math.min(380, (by - top - 40) / 1.75)
      const y = place(s, true)
      pol(0, w * 0.28, y.back + s * 0.52, s, -0.08, '')
      pol(1, w * 0.73, y.back + s * 0.48, s, 0.07, '')
      pol(2, w * 0.5, y.front, s * 1.02, -0.025, d.place)
    }
    route(e, { x: 60, y: by, w: 380, h: bottom - 20 }, 20, { color: accent, width: 6, dot: 11, bg: paper, labels: { font: SANS, size: 20, color: '#333333', halo: paper } })
    txt(ctx, headline(e, d.title), 480, by + 70, { size: 44, weight: 800, color: ink, max: w - 550 })
    const stats = valueStats(e)
    txt(ctx, stats.map((s) => s.value).join(' · '), 480, by + 140, { size: 60, weight: 800, font: BARLOW, color: accent, max: w - 550 })
    txt(ctx, [e.o.show.date ? d.date : '', e.o.show.bike && d.bike ? d.bike : ''].filter(Boolean).join(' · '), 480, by + 188, { size: 24, weight: 600, color: '#6b6150', max: w - 550 })
    if (wantsQr(e)) qr(e, w - 70 - 120, by + 205, 120)
    footer(e, 70, h - 30, '#8a7f6a')
  },

  // Topo: decorative contours, glowing road line, big place name, stat strip.
  topo(e) {
    const { ctx, w, h, P, d } = e
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, P.bg); g.addColorStop(1, P.bg2)
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    contours(ctx, { x: 0, y: 0, w, h }, P.contour, 7)
    const m = 80
    txt(ctx, tagline(e, kicker(e)).toUpperCase(), m, m + 20, { size: 24, weight: 700, color: P.line, track: 6, max: w - 420 })
    brand(e, w - m, m + 22, P.ink, P.line, 'right', 30)
    const bottom = 440
    const box = { x: m, y: 150, w: w - m * 2, h: h - 150 - bottom }
    route(e, box, 40, { color: P.line, glow: P.glow, width: 9, dot: 15, bg: P.bg2, labels: { font: SANS, size: 26, color: P.ink, halo: P.bg2, upper: true } })
    const ty = h - 290
    txt(ctx, headline(e, d.place).toUpperCase(), m, ty, { size: 140, weight: 800, font: BARLOW, color: P.ink, max: w - m * 2 })
    txt(ctx, subtitle(d), m, ty + 52, { size: 32, weight: 500, color: P.mute, max: w - m * 2 })
    ctx.fillStyle = P.mute; ctx.globalAlpha = 0.4; ctx.fillRect(m, ty + 92, w - m * 2, 2); ctx.globalAlpha = 1
    const q = wantsQr(e)
    statsRow(e, statsFor(d, e.o.show).slice(0, q ? 2 : 3), m, ty + 140, (q ? w - m - 160 : w - m) - m, { label: P.mute, value: P.ink, size: 58 })
    if (q) qr(e, w - m - 130, ty + 110, 130)
    footer(e, m, h - 28, P.mute)
  },

  // Retro travel poster: sun, layered hills in the palette's colours, serif title, route in a round badge.
  retro(e) {
    const { ctx, w, h, P, d } = e
    const light = isLight(P.bg) ? P.bg : mix(P.ink, P.line, 0.12)
    const dark = isLight(P.bg) ? P.ink : P.bg
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.7); sky.addColorStop(0, light); sky.addColorStop(1, mix(light, P.line, 0.65))
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h)
    const sun = mix(light, '#ffffff', 0.5)
    ctx.save(); ctx.translate(w * 0.68, h * 0.36)
    for (let i = 0; i < 18; i++) { ctx.rotate((Math.PI * 2) / 18); ctx.globalAlpha = 0.18; ctx.fillStyle = sun; ctx.fillRect(170, -6, 900, 12) }
    ctx.restore(); ctx.globalAlpha = 1
    ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(w * 0.68, h * 0.36, 150, 0, Math.PI * 2); ctx.fill()
    ;[0.2, 0.45, 0.7, 1].forEach((t, li) => {
      ctx.beginPath(); ctx.moveTo(0, h)
      for (let x = 0; x <= w; x += 20) ctx.lineTo(x, h * (0.46 + li * 0.09) + Math.sin(x / (140 - li * 20) + li * 2) * (46 - li * 6) + Math.sin(x / 47 + li) * 10)
      ctx.lineTo(w, h); ctx.fillStyle = mix(P.line, dark, t); ctx.fill()
    })
    ctx.strokeStyle = dark; ctx.lineWidth = 14; ctx.strokeRect(28, 28, w - 56, h - 56)
    txt(ctx, tagline(e, d.source === 'month' ? 'MY MONTH' : 'RIDE TO').toUpperCase(), w / 2, 150, { size: 34, weight: 700, color: mix(dark, P.line, 0.3), align: 'center', track: 14, max: w - 160 })
    txt(ctx, headline(e, d.place), w / 2, 270, { size: 128, weight: 400, font: SERIF, color: dark, align: 'center', max: w - 140 })
    txt(ctx, subtitle(d).toUpperCase(), w / 2, 320, { size: 22, weight: 700, color: mix(dark, P.line, 0.3), align: 'center', track: 6, max: w - 160 })
    const r = Math.min(150, h * 0.11), cx = w / 2, cy = h - 190 - r
    ctx.fillStyle = light; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = sun; ctx.stroke()
    route(e, { x: cx - r * 0.72, y: cy - r * 0.72, w: r * 1.44, h: r * 1.44 }, 6, { color: mix(P.line, dark, 0.45), width: 6, dot: 9, bg: light })
    const stats = valueStats(e)
    txt(ctx, stats.map((s) => s.value).join('  ·  ').toUpperCase(), w / 2, h - 120, { size: 34, weight: 800, font: BARLOW, color: light, align: 'center', track: 4, max: w - 360 })
    txt(ctx, e.o.show.date && d.date ? d.date : '', w / 2, h - 86, { size: 22, weight: 600, color: mix(light, dark, 0.25), align: 'center' })
    brand(e, w / 2, h - 50, light, P.line, 'center', 26)
    if (wantsQr(e)) qr(e, 64, h - 64 - 130, 130)
    footer(e, w / 2, h - 12, mix(light, dark, 0.35), 'center', w - 120)
  },

  // Editorial: giant distance, numbered stop list, thin road line.
  editorial(e) {
    const { ctx, w, h, P, d } = e
    const paper = isLight(P.bg) ? P.bg : '#f2efe8'
    const ink = '#141414'
    const accent = isLight(P.line) || P.line === '#16150f' ? '#e2401c' : P.line
    const m = 70
    ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = accent; ctx.fillRect(0, 0, w, 14)
    const big = e.o.show.distance && d.distance ? d.distance.replace(/\s*km$/, '') : ''
    let y = 360
    if (big) {
      const nw = txt(ctx, big, m - 8, y, { size: 360, weight: 800, font: BARLOW, color: ink, max: w - m * 2 - 160 })
      if (/km$/.test(d.distance ?? '')) txt(ctx, 'KM', m + nw + 4, y, { size: 90, weight: 800, font: BARLOW, color: accent })
    } else y = 200
    txt(ctx, headline(e, d.title), m, y + 80, { size: 52, weight: 800, color: ink, max: w - m * 2 })
    ctx.fillStyle = ink; ctx.fillRect(m, y + 120, w - m * 2, 3)
    if (wantsQr(e)) qr(e, w - m - 140, 40, 140)
    const top = y + 160, foot = 140
    const box = { x: w * 0.44, y: top, w: w * 0.56 - m, h: h - top - foot - 10 }
    route(e, box, 30, { color: ink, width: 5, dot: 12, bg: paper, stopFill: accent })
    const names = d.pins.map((p) => `${p.approx ? '≈ ' : ''}${p.name}`)
    const fit = Math.max(2, Math.floor((h - top - foot - 20) / 116))
    const list = names.length <= fit ? names : [...names.slice(0, fit - 2), `+${names.length - fit + 1} more`, names[names.length - 1]]
    list.forEach((s, i) => {
      const ly = top + 40 + i * 116
      txt(ctx, String(i + 1).padStart(2, '0'), m, ly, { size: 24, weight: 700, font: MONO, color: accent })
      txt(ctx, s, m, ly + 46, { size: 40, weight: 700, color: ink, max: w * 0.4 - m })
    })
    ctx.fillStyle = ink; ctx.fillRect(m, h - foot, w - m * 2, 3)
    const rest = statsFor(d, { ...e.o.show, distance: false, stops: false }).slice(0, 3)
    txt(ctx, rest.map((s) => `${s.label.toUpperCase()} ${s.value}`).join('   '), m, h - 92, { size: 26, weight: 700, font: MONO, color: ink, max: w - m * 2 - 260 })
    brand(e, w - m, h - 92, ink, accent, 'right', 34)
    footer(e, m, h - 40, '#6b675f')
  },

  // Night ride: near-black, glowing gradient road line, mono stats.
  night(e) {
    const { ctx, w, h, P, d } = e
    ctx.fillStyle = '#07060d'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(255,255,255,0.07)'
    for (let y = 30; y < h; y += 40) for (let x = 30; x < w; x += 40) ctx.fillRect(x, y, 3, 3)
    const c1 = isLight(P.line) || P.line === '#16150f' ? '#ff2bd6' : P.line
    const c2 = mix(c1, '#22e7ff', 0.75)
    route(e, { x: 90, y: 130, w: w - 180, h: h - 690 }, 40, { color: '#ffffff', gradient: [c1, c2], glow: c1, width: 5, dot: 12, bg: '#07060d', labels: { font: MONO, size: 24, color: '#cfd3ff', halo: '#07060d', upper: true } })
    brand(e, w - 90, 80, '#ffffff', c1, 'right', 30)
    txt(ctx, tagline(e, kicker(e)).toUpperCase(), 90, h - 420, { size: 26, weight: 700, font: MONO, color: c2, track: 8, max: w - 180 })
    txt(ctx, headline(e, d.title).toUpperCase().replace('→', '▸'), 90, h - 330, { size: 92, weight: 800, font: BARLOW, color: '#ffffff', max: w - 180 })
    const q = wantsQr(e)
    const stats = statsFor(d, e.o.show).slice(0, q ? 2 : 3)
    stats.forEach((s, i) => {
      const x = 90 + i * 300
      rr(ctx, x, h - 270, 270, 120, 18); ctx.strokeStyle = 'rgba(207,211,255,0.35)'; ctx.lineWidth = 2; ctx.stroke()
      txt(ctx, s.label.toUpperCase(), x + 22, h - 228, { size: 20, weight: 700, font: MONO, color: '#8a8fc7', max: 230 })
      txt(ctx, s.value, x + 22, h - 176, { size: 40, weight: 700, font: MONO, color: '#ffffff', max: 230 })
    })
    if (q) qr(e, 90 + 2 * 300 + 70, h - 280, 140)
    footer(e, 90, h - 60, '#6c6f99', 'left', w - 180)
  },

  // Ride pass: a boarding-pass style ticket with the route, numbers and rider details.
  pass(e) {
    const { ctx, w, h, P, d, o } = e
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h)
    contours(ctx, { x: 0, y: 0, w, h }, P.contour, 11)
    const x = 90, y = 100, tw = w - 180, th = h - 200
    const ink = '#1b1a17', soft = '#8b8474', card = '#fbf7ef', panel = '#efe8da'
    const acc = isLight(P.line) || P.line === '#16150f' ? '#c0392b' : P.line
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 50; rr(ctx, x, y, tw, th, 36); ctx.fillStyle = card; ctx.fill(); ctx.restore()
    const cut = y + th - 330
    ctx.fillStyle = P.bg; ctx.beginPath(); ctx.arc(x, cut, 30, 0, Math.PI * 2); ctx.arc(x + tw, cut, 30, 0, Math.PI * 2); ctx.fill()
    ctx.setLineDash([14, 12]); ctx.strokeStyle = '#cfc6b4'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 44, cut); ctx.lineTo(x + tw - 44, cut); ctx.stroke(); ctx.setLineDash([])
    const bk = { ...e, o: { ...o, show: { ...o.show, username: false } } }
    brand(bk, x + 56, y + 80, ink, acc, 'left', 32)
    txt(ctx, tagline(e, d.source === 'month' ? 'MONTH PASS' : 'RIDE PASS').toUpperCase(), x + tw - 56, y + 80, { size: 24, weight: 700, font: MONO, color: soft, align: 'right', track: 4, max: tw / 2 })
    if (d.source === 'month') {
      txt(ctx, 'MONTH', x + 56, y + 170, { size: 20, weight: 700, font: MONO, color: soft })
      txt(ctx, headline(e, d.title).toUpperCase(), x + 56, y + 280, { size: 110, weight: 800, font: BARLOW, color: ink, max: tw - 112 })
    } else {
      txt(ctx, 'FROM', x + 56, y + 170, { size: 20, weight: 700, font: MONO, color: soft })
      txt(ctx, 'TO', x + tw - 56, y + 170, { size: 20, weight: 700, font: MONO, color: soft, align: 'right' })
      const fw = txt(ctx, d.from.toUpperCase(), x + 56, y + 280, { size: 110, weight: 800, font: BARLOW, color: ink, max: tw * 0.4 })
      txt(ctx, d.place.toUpperCase(), x + tw - 56, y + 280, { size: 110, weight: 800, font: BARLOW, color: ink, align: 'right', max: tw - 112 - fw - 40 })
    }
    if (d.source !== 'month') txt(ctx, o.title.trim(), x + 56, y + 322, { size: 26, weight: 600, color: soft, max: tw - 112 })
    const box = { x: x + 56, y: y + 350, w: tw - 112, h: cut - y - 390 }
    rr(ctx, box.x, box.y, box.w, box.h, 22); ctx.fillStyle = panel; ctx.fill()
    route(e, box, 34, { color: acc, width: 7, dot: 13, bg: panel, labels: { font: SANS, size: 22, color: ink, halo: panel } })
    const colW = (tw - 112) / 3
    const top = statsFor(d, { ...o.show, date: false, bike: false }).slice(0, 2)
    const via = d.via.length ? { label: 'Via', value: d.via.length > 2 ? `${d.via[0]} +${d.via.length - 1}` : d.via.join(' · ') } : undefined
    ;[...top, ...(via && o.show.stops ? [via] : [])].slice(0, 3).forEach((s, i) => {
      const sx = x + 56 + i * colW
      txt(ctx, s.label.toUpperCase(), sx, cut + 70, { size: 18, weight: 700, font: MONO, color: soft })
      txt(ctx, s.value, sx, cut + 120, { size: s === via ? 30 : 46, weight: 800, font: s === via ? SANS : BARLOW, color: ink, max: colW - 16 })
    })
    const q = wantsQr(e)
    const row = [
      o.show.username && o.username ? { label: 'Rider', value: `@${o.username}` } : undefined,
      o.show.date && d.date ? { label: 'Date', value: d.date.toUpperCase() } : undefined,
      o.show.bike && d.bike ? { label: 'Motorcycle', value: shortBike(d.bike) } : undefined,
    ].filter(Boolean).slice(0, q ? 2 : 3) as Stat[]
    row.forEach((s, i) => {
      const sx = x + 56 + i * colW
      txt(ctx, s.label.toUpperCase(), sx, cut + 190, { size: 18, weight: 700, font: MONO, color: soft })
      txt(ctx, s.value, sx, cut + 230, { size: 28, weight: 700, color: ink, max: colW - 16 })
    })
    if (q) qr(e, x + tw - 56 - 120, cut + 150, 120)
    footer(e, x + 56, y + th - 30, soft, 'left', tw - 112)
  },

  // Glass: full-bleed photo, serif tagline, glass card with road line and stats.
  glass(e) {
    const { ctx, w, h, P, d } = e
    photo(e, 0, { x: 0, y: 0, w, h })
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.35, 'rgba(0,0,0,0.05)'); g.addColorStop(0.62, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0.85)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    txt(ctx, kicker(e), 80, 110, { size: 24, weight: 700, color: '#ffffff', track: 8, max: w - 420, shadow: true })
    txt(ctx, tagline(e, d.place), 80, 200, { size: 96, weight: 400, font: SERIF, color: '#ffffff', max: w - 160, shadow: true })
    brand(e, w - 80, 110, '#ffffff', P.line, 'right', 30)
    if (wantsQr(e)) qr(e, w - 80 - 140, 240, 140)
    const cw = w - 160, ch = 380, cx = 80, cy = h - ch - 90
    ctx.save(); rr(ctx, cx, cy, cw, ch, 34); ctx.fillStyle = 'rgba(16,16,18,0.55)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore()
    route(e, { x: cx + 30, y: cy + 30, w: cw * 0.46, h: ch - 60 }, 26, { color: '#ffffff', glow: P.glow, width: 6, dot: 11, bg: '#101012' })
    const sx = cx + cw * 0.52
    txt(ctx, headline(e, d.title), sx, cy + 80, { size: 36, weight: 800, color: '#ffffff', max: cw * 0.45 })
    statsFor(d, { ...e.o.show, bike: false }).slice(0, 2).forEach((s, i) => {
      txt(ctx, s.label.toUpperCase(), sx, cy + 150 + i * 110, { size: 18, weight: 600, color: 'rgba(255,255,255,0.65)', track: 4 })
      txt(ctx, s.value, sx, cy + 205 + i * 110, { size: 58, weight: 800, font: BARLOW, color: '#ffffff', max: cw * 0.45 })
    })
    footer(e, 80, h - 40, 'rgba(255,255,255,0.72)')
  },
}

/** Designs that are built around the rider's photo (they show an illustrated placeholder until one is added). */
export const PHOTO_DESIGNS: DesignId[] = ['hero', 'golden', 'split', 'garage', 'album', 'glass']

export const DESIGN_LIST: { id: DesignId; name: string }[] = [
  { id: 'hero', name: 'Rider hero' }, { id: 'golden', name: 'Golden hour' }, { id: 'split', name: 'Split' }, { id: 'garage', name: 'My bike' },
  { id: 'album', name: 'Ride album' }, { id: 'glass', name: 'Photo card' }, { id: 'topo', name: 'Topo' }, { id: 'retro', name: 'Retro' },
  { id: 'editorial', name: 'Editorial' }, { id: 'night', name: 'Night ride' }, { id: 'pass', name: 'Ride pass' },
]

/** Draws a poster into `canvas` at export resolution (or at `width` pixels wide, for thumbnails). */
export function renderPoster(canvas: HTMLCanvasElement, d: PosterData, o: PosterOptions, photos: PosterImage[], width?: number) {
  const [w, h] = FORMAT_SIZE[o.format]
  const out = width ?? EXPORT_WIDTH[o.format]
  const k = out / w
  canvas.width = Math.round(w * k)
  canvas.height = Math.round(h * k)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(k, 0, 0, k, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.textBaseline = 'alphabetic'
  DESIGNS[o.design]({ ctx, w, h, d, o, P: o.palette, photos })
}
