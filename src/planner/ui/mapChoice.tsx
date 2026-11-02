// Shared by the map choosers (PlannerMapView, MeetupMapView): use the real road map (MapLibre, lazy-loaded) when a map
// style is configured and the device can draw it, otherwise the schematic SVG map. The schematic also shows while the
// real map loads and if it fails.
import { Component, useState, type ReactNode } from 'react'
import { mapStyles } from '../../map/geometry.ts'

export const MAP_STYLES = mapStyles(import.meta.env as Record<string, string | undefined>)

function canDrawMaps() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

/** Whether to try the real map, and a callback that switches to the schematic map for good (style failed to load). */
export function useRealMap(): [boolean, () => void] {
  const [real, setReal] = useState(() => !!MAP_STYLES && canDrawMaps())
  return [real && !!MAP_STYLES, () => setReal(false)]
}

/** If the map code throws (or its chunk can't download), show the schematic map instead of an empty card. */
export class MapFallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}
