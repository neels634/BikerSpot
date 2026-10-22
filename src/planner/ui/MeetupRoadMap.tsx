// Real road map for Meet-in-the-Middle: one coloured road line per rider from their start to the shared spot (the
// checked road shape where we have one, else a dotted straight line, labelled), with the previous plan dashed in grey
// while a re-plan is previewed. Lazy-loaded by MeetupMapView; if the style can't load the schematic MeetupMap takes over.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Marker, type GeoJSONSource } from 'maplibre-gl'
import { destById } from '../../data/destinations.ts'
import { boundsOf, routeLegs, type LegShapes, type LngLat } from '../../map/geometry.ts'
import { loadLegShapes } from '../../map/legShapes.ts'
import { fmtClock } from '../engine.ts'
import { spotName, type SpotOption } from '../meetup.ts'
import { RIDER_COLORS } from './MeetupMap.tsx'
import { ZoomControls, approx, casingFor, fitPadding, useMapLibre, type MapStyles } from './maplibreBase.tsx'

const coordOf = (id: string): LngLat | undefined => { const d = destById(id); return d ? [d.lon, d.lat] : undefined }
const GHOST = '#8a8479'

export default function MeetupRoadMap({ option, ghost, className = '', styles, onUnavailable }: { option: SpotOption; ghost?: SpotOption | null; className?: string; styles: MapStyles; onUnavailable: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const markers = useRef<Marker[]>([])
  const [shapes, setShapes] = useState<LegShapes | null>(null)
  const { mapRef, ready, theme } = useMapLibre(box, styles, onUnavailable)
  useEffect(() => { let live = true; void loadLegShapes().then((s) => live && setShapes(s)); return () => { live = false } }, [])
  useEffect(() => () => { markers.current.forEach((m) => m.remove()); markers.current = [] }, [])

  const key = `${option.legs.map((l) => `${l.rider.id}:${l.startId}`).join(',')}>${option.destId}|${ghost ? ghost.legs.map((l) => l.startId).join(',') + '>' + ghost.destId : ''}`
  const riderLegs = useMemo(() => option.legs.map((l) => routeLegs([l.startId, option.destId], coordOf, shapes)[0]).map((l, i) => ({ leg: l, color: RIDER_COLORS[i % RIDER_COLORS.length] })), [key, shapes]) // eslint-disable-line react-hooks/exhaustive-deps
  const ghostLegs = useMemo(() => (ghost && ghost.destId !== option.destId ? ghost.legs.map((l) => routeLegs([l.startId, ghost.destId], coordOf, shapes)[0]) : []), [key, shapes]) // eslint-disable-line react-hooks/exhaustive-deps
  const straightCount = riderLegs.filter((r) => r.leg && !r.leg.road).length

  // Rider lines (and the previous plan's, in grey) as map layers.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const line = (coords: LngLat[], props: Record<string, unknown>) => ({ type: 'Feature' as const, properties: props, geometry: { type: 'LineString' as const, coordinates: coords } })
    const riders = { type: 'FeatureCollection' as const, features: riderLegs.filter((r) => r.leg).map((r) => line(r.leg!.coords, { color: r.color, road: r.leg!.road })) }
    const prev = { type: 'FeatureCollection' as const, features: ghostLegs.filter(Boolean).map((l) => line(l!.coords, {})) }
    const set = (id: string, fc: typeof riders) => {
      const src = map.getSource(id) as GeoJSONSource | undefined
      if (src) src.setData(fc)
      else map.addSource(id, { type: 'geojson', data: fc })
    }
    set('bs-meet-ghost', prev)
    set('bs-meet', riders)
    if (!map.getLayer('bs-meet')) {
      map.addLayer({ id: 'bs-meet-ghost', type: 'line', source: 'bs-meet-ghost', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': GHOST, 'line-opacity': 0.6, 'line-width': 2.5, 'line-dasharray': [2, 2] } })
      map.addLayer({ id: 'bs-meet-casing', type: 'line', source: 'bs-meet', filter: ['==', ['get', 'road'], true], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': casingFor(theme), 'line-width': 8, 'line-opacity': 0.9 } })
      map.addLayer({ id: 'bs-meet', type: 'line', source: 'bs-meet', filter: ['==', ['get', 'road'], true], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 4.5 } })
      map.addLayer({ id: 'bs-meet-straight', type: 'line', source: 'bs-meet', filter: ['==', ['get', 'road'], false], layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.85, 'line-dasharray': [0.6, 1.6] } })
    }
  }, [ready, riderLegs, ghostLegs, theme]) // eslint-disable-line react-hooks/exhaustive-deps

  // Rider and meetup-spot markers (DOM, so names don't depend on the style's fonts).
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markers.current.forEach((m) => m.remove())
    markers.current = []
    const add = (id: string, opts: { dot: string; name: string; kind: string; color?: string; label: string; sub?: string }) => {
      const d = destById(id)
      if (!d) return
      const el = document.createElement('div')
      el.className = 'bs-marker'
      el.dataset.kind = opts.kind
      el.setAttribute('aria-label', opts.label)
      el.innerHTML = `<span class="bs-dot"></span><span class="bs-name"></span>`
      const dot = el.querySelector<HTMLElement>('.bs-dot')!
      dot.textContent = opts.dot
      if (opts.color) dot.style.background = opts.color
      const name = el.querySelector<HTMLElement>('.bs-name')!
      name.textContent = `${approx(id) ? '≈ ' : ''}${opts.name}`
      if (opts.sub) { const s = document.createElement('span'); s.className = 'bs-sub'; s.textContent = opts.sub; name.appendChild(s) }
      markers.current.push(new Marker({ element: el, anchor: 'left', offset: [-13, 0] }).setLngLat([d.lon, d.lat]).addTo(map))
    }
    if (ghost && ghost.destId !== option.destId) add(ghost.destId, { dot: '★', name: `${spotName(ghost.destId)} (before)`, kind: 'ghost', label: `Previous meetup spot: ${spotName(ghost.destId)}` })
    option.legs.forEach((l, i) => add(l.startId, {
      dot: l.rider.name.trim().charAt(0).toUpperCase() || '?', name: `${destById(l.startId)?.name} · ${fmtClock(l.depart)}`, kind: 'rider',
      color: RIDER_COLORS[i % RIDER_COLORS.length], label: `${l.rider.name} leaves ${destById(l.startId)?.name} at ${fmtClock(l.depart)}`,
    }))
    add(option.destId, { dot: '★', name: spotName(option.destId), sub: `Meet ${fmtClock(option.meet)}`, kind: 'dest', label: `Meetup spot: ${spotName(option.destId)}, everyone arrives ${fmtClock(option.meet)}` })
  }, [key, option.meet, option.legs.map((l) => l.depart).join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  const fit = (animate = true) => {
    const map = mapRef.current
    const coords = [...riderLegs.flatMap((r) => r.leg?.coords ?? []), ...ghostLegs.flatMap((l) => l?.coords ?? [])]
    const b = boundsOf(coords.length ? coords : [option.destId, ...option.legs.map((l) => l.startId)].map(coordOf).filter((c): c is LngLat => !!c))
    if (!map || !b) return
    map.fitBounds(b, { padding: fitPadding(map), maxZoom: 12, animate })
  }
  useEffect(() => { fit(false) }, [key, shapes, ready > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`relative h-full w-full ${className}`}>
      {/* Inline position: MapLibre's stylesheet sets .maplibregl-map { position: relative }, which would collapse this to 0 px. */}
      <div ref={box} className="bs-roadmap" style={{ position: 'absolute', inset: 0 }} role="region"
        aria-label={`Road map: ${option.legs.map((l) => `${l.rider.name} from ${destById(l.startId)?.name}`).join(', ')} meeting at ${spotName(option.destId)}`} />
      <ZoomControls map={mapRef} onFit={() => fit()} fitLabel="Fit all riders to view" />
      <div className="pointer-events-none absolute bottom-7 left-2 right-12 flex flex-wrap gap-x-2.5 gap-y-0.5 rounded-lg bg-surface/90 px-2 py-1 text-[10px] font-medium text-ink/80 shadow sm:left-2.5 sm:right-14 sm:gap-x-3 sm:gap-y-1 sm:px-2.5 sm:py-1.5">
        {option.legs.map((l, i) => <span key={l.rider.id} className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full" style={{ background: RIDER_COLORS[i % RIDER_COLORS.length] }} /> {l.rider.name}</span>)}
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-ink" /> Meetup spot</span>
        {ghost && <span className="flex items-center gap-1"><i className="h-0 w-3 border-t-2 border-dashed border-mute" /> Previous plan</span>}
        {straightCount > 0 && <span className="flex items-center gap-1"><i className="h-0 w-4 border-t-2 border-dotted border-mute" /> Straight line, road not mapped yet ({straightCount})</span>}
        {[option.destId, ...option.legs.map((l) => l.startId)].some(approx) && <span>≈ approximate pin</span>}
      </div>
    </div>
  )
}
