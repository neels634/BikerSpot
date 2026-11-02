// What every real road map shares (RoadMap, MeetupRoadMap): one MapLibre map on the configured light/dark style, that
// follows the app theme and gives up (onUnavailable → schematic map) if the style never loads. Only imported by the
// lazy-loaded map chunks, so MapLibre stays out of the main bundle.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { MapLibreMap, setWorkerUrl } from 'maplibre-gl'
// MapLibre looks for its worker next to its own file, which no longer exists after bundling: hand it Vite's bundled copy.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Crosshair, Minus, Plus } from 'lucide-react'
import { PLACE_META } from '../../data/library/places.ts'
import { useResolvedTheme } from '../../theme.ts'

setWorkerUrl(workerUrl)

export type MapStyles = { light: string; dark: string }

// Map data colours (exempt from theme tokens).
export const ROUTE = '#a56a2f'
export const casingFor = (theme: string) => (theme === 'dark' ? '#0f1217' : '#ffffff')

/** Place pinned to an anchor or a region, not the exact spot (shown with ≈). */
export const approx = (id: string) => ['anchor', 'region'].includes(PLACE_META[id]?.conf ?? '')

/**
 * Creates the map once in `box`. `ready` bumps after every style load (first load and theme switches), which is when
 * sources and layers must be (re-)added. `setup` runs once, right after the map is created, to attach handlers.
 */
export function useMapLibre(box: RefObject<HTMLDivElement | null>, styles: MapStyles, onUnavailable: () => void, setup?: (map: MapLibreMap) => void) {
  const mapRef = useRef<MapLibreMap | null>(null)
  const theme = useResolvedTheme()
  const [ready, setReady] = useState(0)
  const failRef = useRef(onUnavailable)
  failRef.current = onUnavailable

  useEffect(() => {
    if (!box.current) return
    let failed = false
    const fail = () => { if (!failed) { failed = true; failRef.current() } }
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
    setup?.(map)
    return () => { window.clearTimeout(timer); map.remove(); mapRef.current = null }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Switch style with the app theme (layers are re-added on style.load).
  const firstTheme = useRef(theme)
  useEffect(() => {
    if (theme === firstTheme.current && ready === 0) return
    mapRef.current?.setStyle(theme === 'dark' ? styles.dark : styles.light)
  }, [theme]) // eslint-disable-line react-hooks/exhaustive-deps

  return { mapRef, ready, theme }
}

/** Zoom in / out / fit buttons in the map's top-right corner. */
export function ZoomControls({ map, onFit, fitLabel }: { map: RefObject<MapLibreMap | null>; onFit: () => void; fitLabel: string }) {
  const btn = 'grid h-9 w-9 place-items-center border-line text-ink hover:bg-surface-2'
  return (
    <div className="absolute right-2.5 top-2.5 flex flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-md" role="group" aria-label="Map zoom">
      <button type="button" className={`${btn} border-b`} aria-label="Zoom in" onClick={() => map.current?.zoomIn()}><Plus size={16} /></button>
      <button type="button" className={`${btn} border-b`} aria-label="Zoom out" onClick={() => map.current?.zoomOut()}><Minus size={16} /></button>
      <button type="button" className={btn} aria-label={fitLabel} onClick={onFit}><Crosshair size={15} /></button>
    </div>
  )
}

/**
 * Padding for fitBounds that leaves room for the zoom buttons and the place names (markers put their name to the right
 * of the dot, so the right edge needs the most), and for the legend at the bottom.
 */
export function fitPadding(map: MapLibreMap) {
  const el = map.getContainer()
  const pad = Math.min(60, Math.max(24, Math.round(Math.min(el.clientWidth, el.clientHeight) * 0.12)))
  return { top: pad, bottom: pad + 36, left: pad, right: pad + Math.min(130, Math.round(el.clientWidth * 0.25)) }
}
