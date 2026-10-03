import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, ImagePlus, Info, X } from 'lucide-react'
import { OUTLINE } from '../components/RouteMap'
import { Field, PageHeader, fmtHours } from '../components/ui'
import { bikeName } from '../data/bikes'
import { destById, destinations, routeById, routes } from '../data/destinations'
import { useStore } from '../store'

type Template = 'minimal' | 'cinematic' | 'dark' | 'scenic' | 'stats'
type Format = 'square' | 'portrait' | 'story'
const SIZES: Record<Format, [number, number]> = { square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920] }
const TEMPLATES: { id: Template; label: string }[] = [
  { id: 'minimal', label: 'Minimal route map' },
  { id: 'cinematic', label: 'Cinematic travel poster' },
  { id: 'dark', label: 'Dark premium' },
  { id: 'scenic', label: 'Scenic photo-led' },
  { id: 'stats', label: 'Statistics card' },
]

interface Cfg {
  template: Template
  format: Format
  title: string
  tag: string
  points: { name: string; lat: number; lon: number }[]
  stats: { label: string; value: string }[]
  brand: boolean
  note?: string
  hue: number
}

/* ---------- drawing helpers ---------- */
const COS = Math.cos((19 * Math.PI) / 180)
const plane = (lat: number, lon: number): [number, number] => [lon * COS, -lat]

function fitTransform(points: Cfg['points'], box: { x: number; y: number; w: number; h: number }, pad: number) {
  const ps = points.map((p) => plane(p.lat, p.lon))
  let x0 = Math.min(...ps.map((p) => p[0])), x1 = Math.max(...ps.map((p) => p[0]))
  let y0 = Math.min(...ps.map((p) => p[1])), y1 = Math.max(...ps.map((p) => p[1]))
  const minSpan = 0.32
  if (x1 - x0 < minSpan) { const c = (x0 + x1) / 2; x0 = c - minSpan / 2; x1 = c + minSpan / 2 }
  if (y1 - y0 < minSpan) { const c = (y0 + y1) / 2; y0 = c - minSpan / 2; y1 = c + minSpan / 2 }
  const iw = box.w - pad * 2
  const ih = box.h - pad * 2
  const k = Math.min(iw / (x1 - x0), ih / (y1 - y0))
  const ox = box.x + pad + (iw - (x1 - x0) * k) / 2
  const oy = box.y + pad + (ih - (y1 - y0) * k) / 2
  return (lat: number, lon: number): [number, number] => {
    const [px, py] = plane(lat, lon)
    return [ox + (px - x0) * k, oy + (py - y0) * k]
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

interface MapTheme { bg?: string; land: string; landStroke: string; grid: string; line: string; glow: string; dot: string; label: string }

function drawMap(ctx: CanvasRenderingContext2D, cfg: Cfg, box: { x: number; y: number; w: number; h: number }, t: MapTheme, radius = 28, scale = 1) {
  ctx.save()
  roundRect(ctx, box.x, box.y, box.w, box.h, radius)
  ctx.clip()
  if (t.bg) { ctx.fillStyle = t.bg; ctx.fillRect(box.x, box.y, box.w, box.h) }
  const tf = fitTransform(cfg.points, box, Math.min(box.w, box.h) * 0.16)
  // grid
  ctx.strokeStyle = t.grid
  ctx.lineWidth = 1
  for (let gx = box.x; gx < box.x + box.w; gx += 54 * scale) { ctx.beginPath(); ctx.moveTo(gx, box.y); ctx.lineTo(gx, box.y + box.h); ctx.stroke() }
  for (let gy = box.y; gy < box.y + box.h; gy += 54 * scale) { ctx.beginPath(); ctx.moveTo(box.x, gy); ctx.lineTo(box.x + box.w, gy); ctx.stroke() }
  // land
  ctx.beginPath()
  OUTLINE.forEach(([lon, lat], i) => { const [x, y] = tf(lat, lon); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) })
  ctx.closePath()
  ctx.fillStyle = t.land
  ctx.fill()
  ctx.strokeStyle = t.landStroke
  ctx.lineWidth = 3 * scale
  ctx.lineJoin = 'round'
  ctx.stroke()
  // route
  const pts = cfg.points.map((p) => tf(p.lat, p.lon))
  const path = new Path2D()
  pts.forEach((p, i) => {
    if (i === 0) return path.moveTo(pts[0][0], pts[0][1])
    const a = pts[i - 1]
    const mx = (a[0] + p[0]) / 2, my = (a[1] + p[1]) / 2
    path.quadraticCurveTo(mx - (p[1] - a[1]) * 0.14, my + (p[0] - a[0]) * 0.14, p[0], p[1])
  })
  ctx.lineCap = 'round'
  ctx.strokeStyle = t.glow
  ctx.lineWidth = 16 * scale
  ctx.stroke(path)
  ctx.strokeStyle = t.line
  ctx.lineWidth = 6 * scale
  ctx.stroke(path)
  // markers + labels
  const fs = 26 * scale
  cfg.points.forEach((p, i) => {
    const [x, y] = pts[i]
    const end = i === 0 || i === pts.length - 1
    ctx.beginPath()
    ctx.arc(x, y, (end ? 14 : 8) * scale, 0, Math.PI * 2)
    ctx.fillStyle = end ? t.line : t.dot
    ctx.fill()
    ctx.lineWidth = 4 * scale
    ctx.strokeStyle = t.bg ?? '#000'
    ctx.stroke()
    if (end) {
      ctx.font = `700 ${fs}px "Inter", sans-serif`
      ctx.fillStyle = t.label
      ctx.textAlign = x > box.x + box.w * 0.62 ? 'right' : 'left'
      const dx = ctx.textAlign === 'right' ? -22 * scale : 22 * scale
      ctx.fillText(p.name.toUpperCase(), x + dx, y + fs * 0.35)
    }
  })
  ctx.restore()
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, o: { size: number; weight?: number; color: string; align?: CanvasTextAlign; display?: boolean; track?: number; max?: number }) {
  let size = o.size
  const font = (sz: number) => `${o.weight ?? 600} ${sz}px ${o.display ? '"Barlow Condensed", "Inter", sans-serif' : '"Inter", sans-serif'}`
  ctx.font = font(size)
  if (o.max) while (ctx.measureText(s).width > o.max && size > 14) { size -= 2; ctx.font = font(size) }
  ctx.fillStyle = o.color
  ctx.textAlign = o.align ?? 'left'
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = `${o.track ?? 0}px`
  ctx.fillText(s, x, y)
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = '0px'
}

function drawPhotoOrScene(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, box: { x: number; y: number; w: number; h: number }, hue = 20) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  if (img) {
    const k = Math.max(box.w / img.width, box.h / img.height)
    ctx.drawImage(img, box.x + (box.w - img.width * k) / 2, box.y + (box.h - img.height * k) / 2, img.width * k, img.height * k)
  } else {
    const g = ctx.createLinearGradient(0, box.y, 0, box.y + box.h)
    g.addColorStop(0, '#1b2a41')
    g.addColorStop(0.55, `hsl(${hue + 10} 70% 45%)`)
    g.addColorStop(1, '#ffb347')
    ctx.fillStyle = g
    ctx.fillRect(box.x, box.y, box.w, box.h)
    const layers = [['#2a2438', 0.55], ['#1a1626', 0.7], ['#0e0b14', 0.85]] as const
    layers.forEach(([c, base], li) => {
      ctx.beginPath()
      ctx.moveTo(box.x, box.y + box.h)
      for (let i = 0; i <= 12; i++) ctx.lineTo(box.x + (box.w / 12) * i, box.y + box.h * (base - 0.08 * Math.abs(Math.sin(i * 1.7 + li * 2.3))))
      ctx.lineTo(box.x + box.w, box.y + box.h)
      ctx.closePath()
      ctx.fillStyle = c
      ctx.fill()
    })
  }
  ctx.restore()
}

function brandMark(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, accent: string, align: 'left' | 'center' = 'left') {
  ctx.font = '800 34px "Barlow Condensed", "Inter", sans-serif'
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = '3px'
  const wb = ctx.measureText('BIKER').width
  const ws = ctx.measureText('SPOT').width
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = '0px'
  const x0 = align === 'center' ? x - (wb + ws + 4) / 2 : x
  text(ctx, 'BIKER', x0, y, { size: 34, weight: 800, color, display: true, track: 3 })
  text(ctx, 'SPOT', x0 + wb + 4, y, { size: 34, weight: 800, color: accent, display: true, track: 3 })
}

function drawStatsRow(ctx: CanvasRenderingContext2D, stats: Cfg['stats'], x: number, y: number, w: number, o: { label: string; value: string; size?: number; align?: CanvasTextAlign }) {
  if (!stats.length) return
  const colW = w / stats.length
  stats.forEach((s, i) => {
    const cx = o.align === 'center' ? x + colW * i + colW / 2 : x + colW * i
    text(ctx, s.label.toUpperCase(), cx, y, { size: 20, weight: 600, color: o.label, track: 3, align: o.align, max: colW - 16 })
    text(ctx, s.value, cx, y + (o.size ?? 56) + 10, { size: o.size ?? 56, weight: 800, color: o.value, display: true, align: o.align, max: colW - 16 })
  })
}

function render(canvas: HTMLCanvasElement, cfg: Cfg, photo: HTMLImageElement | null) {
  const [w, h] = SIZES[cfg.format]
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const m = w * 0.07
  const accent = '#ff5a1f'
  const hue = cfg.hue
  ctx.clearRect(0, 0, w, h)

  if (cfg.template === 'minimal') {
    ctx.fillStyle = '#f3efe6'
    ctx.fillRect(0, 0, w, h)
    text(ctx, cfg.tag.toUpperCase(), m, m + 20, { size: 24, weight: 700, color: accent, track: 5 })
    text(ctx, cfg.title.toUpperCase(), m, m + 20 + w * 0.11, { size: w * 0.105, weight: 800, color: '#151515', display: true, max: w - m * 2 })
    const mapTop = m + 20 + w * 0.17
    const statsH = cfg.stats.length ? 150 : 0
    const mapBox = { x: m, y: mapTop, w: w - m * 2, h: h - mapTop - m - statsH - (cfg.brand ? 50 : 20) }
    drawMap(ctx, cfg, mapBox, { bg: '#e8e2d4', land: '#f7f4ec', landStroke: '#c9c1ad', grid: 'rgba(0,0,0,.05)', line: accent, glow: 'rgba(255,90,31,.2)', dot: '#151515', label: '#151515' }, 18)
    drawStatsRow(ctx, cfg.stats, m, mapBox.y + mapBox.h + 56, w - m * 2, { label: '#7b7568', value: '#151515', size: 60 })
    if (cfg.brand) brandMark(ctx, m, h - m + 6, '#151515', accent)
  }

  if (cfg.template === 'dark') {
    ctx.fillStyle = '#0b0c0e'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(255,255,255,.1)'
    ctx.lineWidth = 2
    roundRect(ctx, 24, 24, w - 48, h - 48, 36)
    ctx.stroke()
    text(ctx, cfg.tag.toUpperCase(), m + 10, m + 30, { size: 24, weight: 700, color: accent, track: 5 })
    text(ctx, cfg.title.toUpperCase(), m + 10, m + 30 + w * 0.12, { size: w * 0.115, weight: 800, color: '#f2f3f5', display: true, max: w - m * 2 - 20 })
    const top = m + 30 + w * 0.2
    const statsH = cfg.stats.length ? 170 : 0
    const mapBox = { x: m + 10, y: top, w: w - m * 2 - 20, h: h - top - m - statsH - (cfg.brand ? 60 : 24) }
    drawMap(ctx, cfg, mapBox, { bg: '#12151a', land: '#1a1f27', landStroke: '#323a47', grid: 'rgba(255,255,255,.035)', line: accent, glow: 'rgba(255,90,31,.28)', dot: '#f2f3f5', label: '#f2f3f5' })
    drawStatsRow(ctx, cfg.stats, m + 10, mapBox.y + mapBox.h + 58, w - m * 2 - 20, { label: '#8b93a0', value: '#fff', size: 62 })
    if (cfg.brand) brandMark(ctx, m + 10, h - m - 6, '#f2f3f5', accent)
    if (photo) { ctx.save(); ctx.beginPath(); ctx.arc(w - m - 90, m + 60, 70, 0, Math.PI * 2); ctx.clip(); drawPhotoOrScene(ctx, photo, { x: w - m - 160, y: m - 10, w: 140, h: 140 }); ctx.restore(); ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(w - m - 90, m + 60, 70, 0, Math.PI * 2); ctx.stroke() }
  }

  if (cfg.template === 'cinematic') {
    drawPhotoOrScene(ctx, photo, { x: 0, y: 0, w, h }, hue)
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, 'rgba(0,0,0,.55)')
    g.addColorStop(0.45, 'rgba(0,0,0,.05)')
    g.addColorStop(1, 'rgba(0,0,0,.8)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    text(ctx, cfg.tag.toUpperCase(), w / 2, m + 24, { size: 24, weight: 700, color: '#ffd9c4', track: 8, align: 'center' })
    const mapBox = { x: m, y: m + 60, w: w - m * 2, h: h * 0.46 }
    drawMap(ctx, cfg, mapBox, { land: 'rgba(255,255,255,.03)', landStroke: 'rgba(255,255,255,.22)', grid: 'rgba(255,255,255,0)', line: '#ffe0cc', glow: 'rgba(255,140,60,.45)', dot: '#fff', label: '#fff' }, 0)
    text(ctx, cfg.title.toUpperCase(), w / 2, h - m - (cfg.stats.length ? 250 : 120), { size: w * 0.13, weight: 800, color: '#fff', display: true, align: 'center', max: w - m * 2 })
    drawStatsRow(ctx, cfg.stats, m, h - m - 90, w - m * 2, { label: 'rgba(255,255,255,.7)', value: '#fff', size: 52, align: 'center' })
    if (cfg.brand) brandMark(ctx, w / 2, h - m + 34, '#fff', accent, 'center')
  }

  if (cfg.template === 'scenic') {
    ctx.fillStyle = '#0d0e11'
    ctx.fillRect(0, 0, w, h)
    const ph = h * 0.5
    drawPhotoOrScene(ctx, photo, { x: 0, y: 0, w, h: ph }, hue)
    const g = ctx.createLinearGradient(0, ph * 0.4, 0, ph)
    g.addColorStop(0, 'rgba(13,14,17,0)')
    g.addColorStop(1, 'rgba(13,14,17,1)')
    ctx.fillStyle = g
    ctx.fillRect(0, ph * 0.4, w, ph * 0.6 + 1)
    text(ctx, cfg.tag.toUpperCase(), m, m + 20, { size: 24, weight: 700, color: '#fff', track: 5 })
    text(ctx, cfg.title.toUpperCase(), m, ph - 20, { size: w * 0.12, weight: 800, color: '#fff', display: true, max: w - m * 2 })
    const bottom = h - m - (cfg.brand ? 50 : 0)
    const mapBox = { x: m, y: ph + 30, w: w * 0.5 - m, h: bottom - ph - 30 }
    drawMap(ctx, cfg, mapBox, { bg: '#14161a', land: '#1b1f26', landStroke: '#323a47', grid: 'rgba(255,255,255,.03)', line: accent, glow: 'rgba(255,90,31,.28)', dot: '#fff', label: '#fff' }, 24, 0.8)
    const sx = w * 0.5 + 24
    const rows = cfg.stats.slice(0, 4)
    rows.forEach((s, i) => {
      const y = ph + 70 + i * ((bottom - ph - 60) / Math.max(rows.length, 3))
      text(ctx, s.label.toUpperCase(), sx, y, { size: 20, weight: 600, color: '#8b93a0', track: 3 })
      text(ctx, s.value, sx, y + 52, { size: 56, weight: 800, color: '#fff', display: true, max: w - sx - m })
    })
    if (cfg.brand) brandMark(ctx, m, h - m + 6, '#f2f3f5', accent)
  }

  if (cfg.template === 'stats') {
    const g = ctx.createLinearGradient(0, 0, w, h)
    g.addColorStop(0, '#ff5a1f')
    g.addColorStop(1, '#a82a05')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    text(ctx, cfg.tag.toUpperCase(), m, m + 20, { size: 24, weight: 700, color: 'rgba(255,255,255,.85)', track: 5 })
    text(ctx, cfg.title.toUpperCase(), m, m + 20 + w * 0.1, { size: w * 0.09, weight: 800, color: '#fff', display: true, max: w - m * 2 })
    const dist = cfg.stats.find((s) => /distance/i.test(s.label))
    if (dist) {
      text(ctx, dist.value.replace(/\s*km.*/, ''), m, m + 20 + w * 0.1 + w * 0.3, { size: w * 0.3, weight: 800, color: '#fff', display: true })
      const dw = ctx.measureText(dist.value.replace(/\s*km.*/, '')).width
      text(ctx, 'KM', m + dw + 14, m + 20 + w * 0.1 + w * 0.3, { size: w * 0.07, weight: 800, color: 'rgba(255,255,255,.8)', display: true })
      if (/straight/i.test(dist.label)) text(ctx, 'STRAIGHT-LINE', m, m + 20 + w * 0.1 + w * 0.34, { size: 22, weight: 700, color: 'rgba(255,255,255,.8)', track: 4 })
    }
    const rest = cfg.stats.filter((s) => s !== dist)
    const baseY = m + 20 + w * 0.1 + w * 0.4
    const mapBox = { x: m, y: baseY + (rest.length ? 150 : 20), w: w - m * 2, h: h - baseY - (rest.length ? 150 : 20) - m - (cfg.brand ? 50 : 0) }
    drawStatsRow(ctx, rest.slice(0, 3), m, baseY + 20, w - m * 2, { label: 'rgba(255,255,255,.75)', value: '#fff', size: 52 })
    drawMap(ctx, cfg, mapBox, { bg: 'rgba(0,0,0,.28)', land: 'rgba(0,0,0,.25)', landStroke: 'rgba(255,255,255,.3)', grid: 'rgba(255,255,255,.05)', line: '#fff', glow: 'rgba(255,255,255,.25)', dot: '#fff', label: '#fff' }, 28)
    if (cfg.brand) brandMark(ctx, m, h - m + 6, '#fff', '#111')
    if (photo) { ctx.save(); ctx.beginPath(); ctx.arc(w - m - 70, mapBox.y + mapBox.h - 70, 60, 0, Math.PI * 2); ctx.clip(); drawPhotoOrScene(ctx, photo, { x: w - m - 130, y: mapBox.y + mapBox.h - 130, w: 120, h: 120 }); ctx.restore(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(w - m - 70, mapBox.y + mapBox.h - 70, 60, 0, Math.PI * 2); ctx.stroke() }
  }
  if (cfg.note) text(ctx, cfg.note, w - m, h - 24, { size: 17, weight: 500, color: cfg.template === 'minimal' ? '#7b7568' : 'rgba(255,255,255,.55)', align: 'right' })
}

/* ---------- page ---------- */
export default function PosterPage() {
  const s = useStore()
  const [params] = useSearchParams()
  const completed = s.rides.filter((r) => r.completed)
  const initialRide = params.get('ride') && completed.find((r) => r.id === params.get('ride')) ? params.get('ride')! : ''
  const [mode, setMode] = useState<'ride' | 'route'>(params.get('route') ? 'route' : 'ride')
  const [rideId, setRideId] = useState(initialRide || completed[0]?.id || '')
  const [fromId, setFromId] = useState(routeById(params.get('route') ?? '')?.from ?? 'pune')
  const [toId, setToId] = useState(routeById(params.get('route') ?? '')?.to ?? 'lonavala')
  const [template, setTemplate] = useState<Template>('dark')
  const [format, setFormat] = useState<Format>('portrait')
  const [title, setTitle] = useState('')
  const [show, setShow] = useState({ distance: true, date: true, duration: true, bike: true, verify: true })
  const [brand, setBrand] = useState(true)
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null)
  const [err, setErr] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const ride = completed.find((r) => r.id === rideId)
  const cfg: Cfg | null = useMemo(() => {
    if (mode === 'ride') {
      if (!ride) return null
      const route = ride.routeId ? routeById(ride.routeId) : undefined
      if (!route) return null
      const ids = [route.from, ...route.via, route.to]
      const stats: Cfg['stats'] = []
      if (show.distance) stats.push({ label: 'Distance', value: `${ride.km} km` })
      if (show.date) stats.push({ label: 'Date', value: new Date(ride.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) })
      if (show.duration && ride.hours) stats.push({ label: 'Duration', value: fmtHours(ride.hours) })
      const bn = bikeName(ride.bikeId)
      if (show.bike && bn) stats.push({ label: 'Motorcycle', value: bn.replace(/^(Royal Enfield|Triumph|KTM|Honda|Bajaj|Yamaha|Suzuki|Hero) /, '') })
      return {
        template, format, brand,
        title: title.trim() || ride.title,
        tag: 'Completed ride',
        hue: destById(route.to)!.hue,
        points: ids.map((id) => destById(id)!).map((d) => ({ name: d.name, lat: d.lat, lon: d.lon })),
        stats,
        note: show.verify ? (ride.verification === 'manual' ? 'Self-reported ride' : ride.verification === 'gps' ? 'GPS recorded' : ride.verification === 'destination' ? 'Destination verified' : 'Reviewed') : undefined,
      }
    }
    const a = destById(fromId)!, b = destById(toId)!
    if (a.id === b.id) return null
    const route = routes.find((r) => r.from === a.id && r.to === b.id)
    const straight = haversine(a.lat, a.lon, b.lat, b.lon)
    const stats: Cfg['stats'] = []
    if (show.distance) stats.push(route ? { label: 'Route distance', value: `${route.km} km` } : { label: 'Straight-line distance', value: `${Math.round(straight)} km` })
    if (show.duration && route) stats.push({ label: 'Est. time', value: `~${fmtHours(route.hours)}` })
    return {
      template, format, brand,
      title: title.trim() || `${a.name} to ${b.name}`,
      hue: b.hue,
      tag: 'Planned route', // manual routes are never presented as completed rides
      points: (route ? [route.from, ...route.via, route.to].map((id) => destById(id)!) : [a, b]).map((d) => ({ name: d.name, lat: d.lat, lon: d.lon })),
      stats,
      note: route ? undefined : 'No curated route — straight-line distance',
    }
  }, [mode, ride, fromId, toId, template, format, title, show, brand])

  useEffect(() => {
    if (!cfg || !canvasRef.current) return
    let live = true
    Promise.all([document.fonts.load('800 80px "Barlow Condensed"'), document.fonts.load('700 30px "Inter"')]).catch(() => {}).finally(() => {
      if (live && canvasRef.current) render(canvasRef.current, cfg, photo)
    })
    return () => { live = false }
  }, [cfg, photo])

  const onPhoto = (f?: File) => {
    if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setErr('Use a JPEG, PNG or WebP photo.')
    if (f.size > 10 * 1024 * 1024) return setErr('Photo is larger than 10 MB.')
    setErr('')
    const img = new Image()
    img.onload = () => setPhoto(img)
    img.src = URL.createObjectURL(f)
  }

  const download = () => {
    canvasRef.current?.toBlob((b) => {
      if (!b) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(b)
      a.download = `bikerspot-${(cfg?.title ?? 'route').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${format}.png`
      a.click()
      URL.revokeObjectURL(a.href)
      s.say('Poster exported')
    }, 'image/png')
  }

  return (
    <div>
      <PageHeader title="Poster studio" sub="Turn a completed ride or a planned route into a shareable graphic." />
      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <div className="card space-y-4 p-4 lg:sticky lg:top-20 lg:self-start">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1" role="group" aria-label="Input mode">
            {(['ride', 'route'] as const).map((m) => <button key={m} className={`btn !rounded-lg !py-2 ${mode === m ? 'btn-primary' : ''}`} onClick={() => setMode(m)} aria-pressed={mode === m}>{m === 'ride' ? 'Completed ride' : 'Manual route'}</button>)}
          </div>
          {mode === 'ride' ? (
            <Field label="Ride">
              <select className="input" value={rideId} onChange={(e) => setRideId(e.target.value)}>
                {completed.length === 0 && <option value="">No completed rides yet</option>}
                {completed.map((r) => <option key={r.id} value={r.id}>{r.title} · {r.km} km</option>)}
              </select>
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start"><select className="input" value={fromId} onChange={(e) => setFromId(e.target.value)}>{destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
              <Field label="Destination"><select className="input" value={toId} onChange={(e) => setToId(e.target.value)}>{destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
            </div>
          )}
          <Field label="Custom title"><input className="input" value={title} placeholder={cfg?.title ?? ''} maxLength={40} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Template">
            <div className="grid grid-cols-1 gap-1.5">{TEMPLATES.map((t) => <button key={t.id} className="chip !justify-start !rounded-xl !py-2" aria-pressed={template === t.id} onClick={() => setTemplate(t.id)}>{t.label}</button>)}</div>
          </Field>
          <Field label="Format">
            <div className="grid grid-cols-3 gap-1.5">{(['square', 'portrait', 'story'] as const).map((f) => <button key={f} className="chip !flex-col !gap-0 !rounded-xl !py-2 capitalize" aria-pressed={format === f} onClick={() => setFormat(f)}>{f}<span className="text-[10px] opacity-70">{SIZES[f].join('×')}</span></button>)}</div>
          </Field>
          <div className="space-y-1.5 text-sm">
            <div className="text-xs font-semibold text-mute">Show</div>
            {([['distance', 'Distance'], ['date', 'Date'], ['duration', 'Duration'], ['bike', 'Motorcycle'], ['verify', 'Verification note']] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" className="accent-[#ff5a1f]" checked={show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} disabled={mode === 'route' && (k === 'date' || k === 'bike' || k === 'verify')} /> {label}</label>
            ))}
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#ff5a1f]" checked={brand} onChange={(e) => setBrand(e.target.checked)} /> BikerSpot branding</label>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-semibold text-mute">Rider photo (optional)</div>
            {photo ? (
              <button className="btn btn-ghost w-full" onClick={() => setPhoto(null)}><X size={14} /> Remove photo</button>
            ) : (
              <button className="btn btn-ghost w-full" onClick={() => fileRef.current?.click()}><ImagePlus size={15} /> Add photo</button>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
            {err && <div role="alert" className="mt-1 text-xs text-bad">{err}</div>}
          </div>
          <button className="btn btn-primary w-full !py-3" onClick={download} disabled={!cfg}><Download size={16} /> Download PNG</button>
        </div>

        <div>
          {!cfg ? (
            <div className="card grid place-items-center p-12 text-center text-sm text-mute">
              {mode === 'ride' ? (completed.length ? 'This ride has no linked route yet, so there is no map to draw. Pick a ride that used a curated route.' : 'Log a completed ride first, or switch to Manual route.') : 'Choose two different places.'}
            </div>
          ) : (
            <div className="card grid place-items-center p-4 sm:p-6">
              <canvas ref={canvasRef} className="max-h-[78vh] w-auto max-w-full rounded-xl shadow-2xl" style={{ aspectRatio: `${SIZES[format][0]} / ${SIZES[format][1]}` }} aria-label="Poster preview" />
            </div>
          )}
          <p className="mt-3 flex items-start gap-2 text-xs text-mute"><Info size={14} className="mt-0.5 shrink-0" /> Missing data is omitted, not invented. Manual routes are labelled “Planned route” and never shown as completed or verified. Map is schematic in this prototype.</p>
        </div>
      </div>
    </div>
  )
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371
  const toR = (d: number) => (d * Math.PI) / 180
  const a = Math.sin(toR(lat2 - lat1) / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(toR(lon2 - lon1) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}
