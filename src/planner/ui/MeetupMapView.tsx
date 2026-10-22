// Chooses the Meet-up map: the real road map when a map style is configured and the device can draw it, otherwise the
// schematic SVG map (also shown while the real map loads and if it fails). Same rules as PlannerMapView.
import { lazy, Suspense, type ComponentProps } from 'react'
import { MAP_STYLES, MapFallback, useRealMap } from './mapChoice.tsx'
import { MeetupMap } from './MeetupMap.tsx'

const MeetupRoadMap = lazy(() => import('./MeetupRoadMap.tsx'))

export function MeetupMapView(props: ComponentProps<typeof MeetupMap>) {
  const [real, unavailable] = useRealMap()
  const schematic = <MeetupMap {...props} />
  if (!real || !MAP_STYLES) return schematic
  return (
    <MapFallback fallback={schematic}>
      <Suspense fallback={schematic}>
        <MeetupRoadMap {...props} styles={MAP_STYLES} onUnavailable={unavailable} />
      </Suspense>
    </MapFallback>
  )
}
