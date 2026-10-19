// Real road map for planner routes: MapLibre with the configured tile style (MapTiler by default), the actual road
// line for each leg where we have one, and the same stop/service markers as the schematic map. Lazy-loaded by
// PlannerMapView; if the style can't load it calls onUnavailable and the schematic map takes over.
import { useEffect, useMemo, useRef, useState } from 'react'
import { MapLibreMap, Marker, Popup, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
// MapLibre looks for its worker next to its own file, which no longer exists after bundling: hand it Vite's bundled copy.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Crosshair, Minus, Plus } from 'lucide-react'
import { destById, destinations } from '../../data/destinations.ts'
import { PLACE_META } from '../../data/library/places.ts'
import { boundsOf, routeLegs, type LegShapes, type LngLat } from '../../map/geometry.ts'
import { loadLegShapes } from '../../map/legShapes.ts'
import { useResolvedTheme } from '../../theme.ts'
import { traitsOf } from '../catalog.ts'
import type { PlanPoint, Service } from '../types.ts'

export interface RoadMapProps {
  points: PlanPoint[]
  alternatives?: { id: string; label: string; destIds: string[] }[]
  services: Service[]
  activeId?: string | null
  onSelect?: (pointId: string) => void
  onAddPlace?: (destId: string) => void
  className?: string
  styles: { light: string; dark: string }
  onUnavailable: () => void
}

// Map data colours (exempt from theme tokens): route, start, destination, services — same as the schematic map.
const ROUTE = '#a56a2f'
const CASING_LIGHT = '#ffffff'
const CASING_DARK = '#0f1217'
const coordOf = (id: string): LngLat | undefined => { const d = destById(id); return d ? [d.lon, d.lat] : undefined }
setWorkerUrl(workerUrl)

const approx = (id: string) => ['anchor', 'region'].includes(PLACE_META[id]?.conf ?? '')

export default function RoadMap({ points, alternatives = [], services, activeId, onSelect, onAddPlace, className = '', styles, onUnavailable }: RoadMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markers = useRef<Marker[]>([])
  const theme = useResolvedTheme()
  const [shapes, setShapes] = useState<LegShapes | null>(null)
  const [ready, setReady] = useState(0) // bumps after every style load so layers are re-added
  const handlers = useRef({ onSelect, onAddPlace, onUnavailable })
  handlers.current = { onSelect, onAddPlace, onUnavailable }

  useEffect(() => { let live = true; void loadLegShapes().then((s) => live && setShapes(s)); return () => { live = false } }, [])

  const destIds = points.map((p) => p.destId)
  const key = destIds.join('>')
  const legs = useMemo(() => routeLegs(destIds, coordOf, shapes), [key, shapes]) // eslint-disable-line react-hooks/exhaustive-deps
  const altLegs = useMemo(() => alternatives.map((a) => routeLegs(a.destIds, coordOf, shapes)), [alternatives.map((a) => a.destIds.join('>')).join('|'), shapes]) // eslint-disable-line react-hooks/exhaustive-deps
  const straightCount = legs.filter((l) => !l.road).length

  // Create the map once.
  useEffect(() => {
    if (!box.current) return
    let failed = false
    const fail = () => { if (!failed) { failed = true; handlers.current.onUnavailable() } }
    let map: MapLibreMap
    try {
      map = new MapLibreMap({
        container: box.current,
        style: theme === 'dark' ? styles.dark : styles.light,
        bounds: [72.6, 15.6, 80.9, 22.1], // Maharashtra until the route is fitted
        attributionControl: { compact: true },
        cooperativeGestures: window.matchMedia?.('(pointer: coarse)').matches ?? false, // two-finger pan on phones, so the page still scrolls
        dragRotate: false,
        pitchWithRotate: false,
        maxZoom: 17,
      })
    } catch {
      fail() // e.g. WebGL unavailable
      return
    }
    mapRef.current = map
    map.touchZoomRotate.disableRotation()
    const timer = window.setTimeout(() => { if (!map.isStyleLoaded()) fail() }, 15000)
    map.on('style.load', () => setReady((n) => n + 1))
    map.on('error', (e) => {
      // A tile hiccup is fine; a style that never loads (bad key, offline) means fall back to the schematic map.
      const msg = String((e as { error?: { message?: string } }).error?.message ?? '')
      if (!map.isStyleLoaded() && /style|401|403|Failed to fetch|NetworkError/i.test(msg)) fail()
    })
    map.on('click', 'bs-places', (e) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      if (id) handlers.current.onAddPlace?.(id)
    })
    const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 10, className: 'bs-popup' })
    map.on('mousemove', 'bs-places', (e) => {
      const f = e.features?.[0]
      if (!f) return
      map.getCanvas().style.cursor = handlers.current.onAddPlace ? 'pointer' : ''
      const name = String(f.properties?.name ?? '')
      popup.setLngLat(e.lngLat).setText(handlers.current.onAddPlace ? `Add ${name} as a stop` : name).addTo(map)
    })
    map.on('mouseleave', 'bs-places', () => { map.getCanvas().style.cursor = ''; popup.remove() })
    return () => { window.clearTimeout(timer); markers.current.forEach((m) => m.remove()); markers.current = []; map.remove(); mapRef.current = null }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Switch style with the app theme (layers are re-added on style.load).
  const firstTheme = useRef(theme)
  useEffect(() => {
    if (theme === firstTheme.current && ready === 0) return
    mapRef.current?.setStyle(theme === 'dark' ? styles.dark : styles.light)
  }, [theme]) // eslint-disable-line react-hooks/exhaustive-deps

  // Route, alternatives and context places as map layers.
  useEffect(() => {
    const map = mapRef.current
    // `ready` only bumps on style.load, after which sources and layers can be added (isStyleLoaded() can still be
    // false then while sprites/tiles load, so don't gate on it).
    if (!map || !ready) return
    const onRoute = new Set(destIds)
    const data = {
      route: {
        type: 'FeatureCollection' as const,
        features: legs.map((l) => ({ type: 'Feature' as const, properties: { road: l.road, ret: l.isReturn }, geometry: { type: 'LineString' as const, coordinates: l.coords } })),
      },
      alts: {
        type: 'FeatureCollection' as const,
        features: altLegs.flat().map((l) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: l.coords } })),
      },
      places: {
        type: 'FeatureCollection' as const,
        features: destinations.filter((d) => !onRoute.has(d.id)).map((d) => ({ type: 'Feature' as const, properties: { id: d.id, name: d.name }, geometry: { type: 'Point' as const, coordinates: [d.lon, d.lat] } })),
      },
    }
    const set = (id: string, fc: typeof data.route | typeof data.alts | typeof data.places) => {
      const src = map.getSource(id) as GeoJSONSource | undefined
      if (src) src.setData(fc)
      else map.addSource(id, { type: 'geojson', data: fc })
    }
    set('bs-alts', data.alts)
    set('bs-route', data.route)
    set('bs-places', data.places)
    const casing = theme === 'dark' ? CASING_DARK : CASING_LIGHT
    if (!map.getLayer('bs-alts')) {
      map.addLayer({ id: 'bs-places', type: 'circle', source: 'bs-places', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 2.5, 11, 5], 'circle-color': '#a39d94', 'circle-stroke-color': casing, 'circle-stroke-width': 1.5 } })
      map.addLayer({ id: 'bs-alts', type: 'line', source: 'bs-alts', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#8a8479', 'line-opacity': 0.55, 'line-width': 2.5, 'line-dasharray': [2, 2] } })
      map.addLayer({ id: 'bs-route-casing', type: 'line', source: 'bs-route', filter: ['==', ['get', 'road'], true], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': casing, 'line-width': 8, 'line-opacity': 0.9 } })
      map.addLayer({ id: 'bs-route', type: 'line', source: 'bs-route', filter: ['all', ['==', ['get', 'road'], true], ['==', ['get', 'ret'], false]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ROUTE, 'line-width': 4.5 } })
      map.addLayer({ id: 'bs-route-return', type: 'line', source: 'bs-route', filter: ['all', ['==', ['get', 'road'], true], ['==', ['get', 'ret'], true]], layout: { 'line-join': 'round' }, paint: { 'line-color': ROUTE, 'line-width': 4.5, 'line-dasharray': [2, 1.5] } })
      map.addLayer({ id: 'bs-route-straight', type: 'line', source: 'bs-route', filter: ['==', ['get', 'road'], false], layout: { 'line-join': 'round' }, paint: { 'line-color': ROUTE, 'line-width': 3, 'line-opacity': 0.85, 'line-dasharray': [0.6, 1.6] } })
    }
  }, [ready, legs, altLegs, theme]) // eslint-disable-line react-hooks/exhaustive-deps

  // Stop markers (DOM, so names don't depend on the style's fonts) and fit the view to the route.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markers.current.forEach((m) => m.remove())
    markers.current = []
    const svcBy = new Map<string, Service[]>()
    for (const s of services) svcBy.set(s.pointId, [...(svcBy.get(s.pointId) ?? []), s])
    const firstOf = new Map<string, number>()
    points.forEach((p, i) => { if (!firstOf.has(p.destId)) firstOf.set(p.destId, i) })
    let stop = 0
    points.forEach((p, i) => {
      if (p.kind === 'waypoint') stop++
      if (firstOf.get(p.destId) !== i) return // a round trip doesn't draw the start twice
      const d = destById(p.destId)
      if (!d) return
      const isStart = p.kind === 'start'
      const isDest = p.kind === 'destination'
      const scenic = !isStart && traitsOf(p.destId).some((t) => t === 'scenic' || t === 'photo')
      const active = activeId === p.id || (isStart && points[points.length - 1]?.id === activeId)
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'bs-marker'
      el.dataset.kind = isStart ? 'start' : isDest ? 'dest' : 'stop'
      if (active) el.dataset.active = 'true'
      if (scenic) el.dataset.scenic = 'true'
      const label = isStart ? 'S' : isDest ? '★' : String(stop)
      const name = `${approx(p.destId) ? '≈ ' : ''}${d.name}`
      el.setAttribute('aria-label', `${d.name}, ${isStart ? 'start' : isDest ? 'destination' : `stop ${stop}`}${approx(p.destId) ? ', approximate location' : ''}`)
      el.innerHTML = `<span class="bs-dot"></span><span class="bs-name"></span><span class="bs-svc"></span>`
      el.querySelector('.bs-dot')!.textContent = label
      el.querySelector('.bs-name')!.textContent = name
      const svc = el.querySelector('.bs-svc')!
      for (const s of svcBy.get(p.id) ?? []) {
        const b = document.createElement('i')
        b.dataset.svc = s.kind
        b.textContent = s.kind === 'fuel' ? 'F' : 'C'
        b.title = s.kind === 'fuel' ? 'Fuel stop (town-level, unverified)' : 'Food stop (venue not specified)'
        svc.appendChild(b)
      }
      el.addEventListener('click', (e) => { e.stopPropagation(); handlers.current.onSelect?.(p.id) })
      markers.current.push(new Marker({ element: el, anchor: 'left', offset: [-13, 0] }).setLngLat([d.lon, d.lat]).addTo(map))
    })
  }, [key, services.map((s) => s.key).join(','), activeId]) // eslint-disable-line react-hooks/exhaustive-deps

  const fit = (animate = true) => {
    const map = mapRef.current
    const b = boundsOf([...legs.flatMap((l) => l.coords), ...altLegs.flat().flatMap((l) => l.coords), ...destIds.map(coordOf).filter((c): c is LngLat => !!c)])
    if (!map || !b) return
    const pad = Math.min(60, Math.max(24, Math.round(Math.min(map.getContainer().clientWidth, map.getContainer().clientHeight) * 0.12)))
    map.fitBounds(b, { padding: { top: pad, bottom: pad + 36, left: pad, right: pad + 40 }, maxZoom: 13, animate })
  }
  useEffect(() => { fit(false) }, [key, shapes, ready > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  const zoomBtn = 'grid h-9 w-9 place-items-center border-line text-ink hover:bg-surface-2'
  return (
    <div className={`relative h-full w-full ${className}`}>
      {/* Inline position: MapLibre's stylesheet sets .maplibregl-map { position: relative }, which would collapse this to 0 px. */}
      <div ref={box} className="bs-roadmap" style={{ position: 'absolute', inset: 0 }} role="region" aria-label={`Road map: ${points.map((p) => destById(p.destId)?.name).join(', then ')}`} />
      <div className="absolute right-2.5 top-2.5 flex flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-md" role="group" aria-label="Map zoom">
        <button type="button" className={`${zoomBtn} border-b`} aria-label="Zoom in" onClick={() => mapRef.current?.zoomIn()}><Plus size={16} /></button>
        <button type="button" className={`${zoomBtn} border-b`} aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut()}><Minus size={16} /></button>
        <button type="button" className={zoomBtn} aria-label="Fit route to view" onClick={() => fit()}><Crosshair size={15} /></button>
      </div>
      <div className="pointer-events-none absolute bottom-7 left-2 right-12 flex flex-wrap gap-x-2.5 gap-y-0.5 rounded-lg bg-surface/90 px-2 py-1 text-[10px] font-medium text-ink/80 shadow sm:left-2.5 sm:right-14 sm:gap-x-3 sm:gap-y-1 sm:px-2.5 sm:py-1.5">
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-good" /> Start</span>
        <span className="hidden items-center gap-1 sm:flex"><i className="h-2.5 w-2.5 rounded-full bg-accent" /> Stop</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-ink" /> Destination</span>
        <span className="hidden items-center gap-1 sm:flex"><i className="h-2.5 w-2.5 rounded-sm bg-[#2f6fb2]" /> Fuel</span>
        <span className="hidden items-center gap-1 sm:flex"><i className="h-2.5 w-2.5 rounded-sm bg-[#c9751b]" /> Food</span>
        <span className="flex items-center gap-1"><i className="h-[3px] w-4 rounded bg-[#a56a2f]" /> Road route</span>
        {straightCount > 0 && <span className="flex items-center gap-1"><i className="h-0 w-4 border-t-2 border-dotted border-[#a56a2f]" /> Straight line, road not mapped yet ({straightCount})</span>}
        {points.some((p) => approx(p.destId)) && <span>≈ approximate pin</span>}
      </div>
    </div>
  )
}
