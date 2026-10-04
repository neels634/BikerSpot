// Pure formatting helpers (no React) so planner logic stays testable under Node.
export const hoursLabel = (h: number) => {
  const total = Math.round(h * 60)
  const hh = Math.floor(total / 60)
  const mm = total % 60
  return hh === 0 ? `${mm}m` : `${hh}h${mm ? ` ${mm}m` : ''}`
}
export const kmLabel = (km: number) => `${Math.round(km).toLocaleString('en-IN')} km`
