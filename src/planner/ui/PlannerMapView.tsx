// Chooses the route map: the real road map (MapLibre, lazy-loaded) when a map style is configured and the device can
// draw it, otherwise the schematic SVG map. The schematic also shows while the real map loads and if it fails.
import { Component, lazy, Suspense, useState, type ComponentProps, type ReactNode } from 'react'
import { mapStyles } from '../../map/geometry.ts'
import { PlannerMap } from './PlannerMap.tsx'

const RoadMap = lazy(() => import('./RoadMap.tsx'))
const STYLES = mapStyles(import.meta.env as Record<string, string | undefined>)

function canDrawMaps() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

/** If the map code throws (or its chunk can't download), show the schematic map instead of an empty card. */
class Fallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

type Props = ComponentProps<typeof PlannerMap>

export function PlannerMapView(props: Props) {
  const [real, setReal] = useState(() => !!STYLES && canDrawMaps())
  const schematic = <PlannerMap {...props} />
  if (!real || !STYLES) return schematic
  return (
    <Fallback fallback={schematic}>
      <Suspense fallback={schematic}>
        <RoadMap {...props} styles={STYLES} onUnavailable={() => setReal(false)} />
      </Suspense>
    </Fallback>
  )
}
