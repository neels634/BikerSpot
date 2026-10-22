// Chooses the route map: the real road map (MapLibre, lazy-loaded) when a map style is configured and the device can
// draw it, otherwise the schematic SVG map. The schematic also shows while the real map loads and if it fails.
import { lazy, Suspense, type ComponentProps } from 'react'
import { MAP_STYLES, MapFallback, useRealMap } from './mapChoice.tsx'
import { PlannerMap } from './PlannerMap.tsx'

const RoadMap = lazy(() => import('./RoadMap.tsx'))

type Props = ComponentProps<typeof PlannerMap>

export function PlannerMapView(props: Props) {
  const [real, unavailable] = useRealMap()
  const schematic = <PlannerMap {...props} />
  if (!real || !MAP_STYLES) return schematic
  return (
    <MapFallback fallback={schematic}>
      <Suspense fallback={schematic}>
        <RoadMap {...props} styles={MAP_STYLES} onUnavailable={unavailable} />
      </Suspense>
    </MapFallback>
  )
}
