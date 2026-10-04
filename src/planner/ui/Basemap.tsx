// Shared schematic basemap (sea, grid, Maharashtra outline, Sahyadri hint) used by the planner maps.
// Reuses the outline and projection exported by components/RouteMap; `u` scales strokes and text to the current zoom.
import { OUTLINE, project } from '../../components/RouteMap.tsx'

export function Basemap({ u }: { u: number }) {
  const outline = OUTLINE.map(([lon, lat]) => project(lat, lon).join(',')).join(' ')
  return (
    <>
      <defs>
        <pattern id="pm-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#7a6a50" strokeOpacity=".08" /></pattern>
        <linearGradient id="pm-sea" x1="0" x2="1"><stop offset="0" stopColor="#cfe0e8" /><stop offset="1" stopColor="#e9eff1" /></linearGradient>
      </defs>
      <rect x="-3000" y="-3000" width="7000" height="7000" fill="#e9eff1" />
      <rect x="-3000" y="-3000" width="3200" height="7000" fill="url(#pm-sea)" />
      <rect x="-3000" y="-3000" width="7000" height="7000" fill="url(#pm-grid)" />
      <polygon points={outline} fill="#f6f1e6" stroke="#cbbd9f" strokeWidth={2 * u} strokeLinejoin="round" />
      <path d={`M${project(20.2, 73.5).join(',')} C ${project(19, 73.4).join(' ')}, ${project(17.5, 73.6).join(' ')}, ${project(15.9, 74.0).join(' ')}`} stroke="#8a7a5c" strokeOpacity=".14" strokeWidth={16 * u} fill="none" strokeLinecap="round" />
      <text x={project(17.8, 72.55)[0]} y={project(17.8, 72.55)[1]} fill="#5b8fa8" fillOpacity=".8" fontSize={14 * u} letterSpacing="3" transform={`rotate(-90 ${project(17.8, 72.55)[0]} ${project(17.8, 72.55)[1]})`}>ARABIAN SEA</text>
    </>
  )
}
