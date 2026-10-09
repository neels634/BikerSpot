// Exports the 1,000 library routes with road-routed distances, times and a 07:00-departure itinerary to CSV,
// using the app's own library + engine code so the numbers match the UI exactly.
// Run: node --import ./scripts/ts-resolve.mjs scripts/route-library/export_csv.ts > out.csv
import { destById } from '../../src/data/destinations.ts'
import { PLACE_META } from '../../src/data/library/places.ts'
import { fmtClock } from '../../src/planner/engine.ts'
import { destinationOf, itineraryFor, libraryRoutes } from '../../src/planner/library.ts'
import { defaultPrefs } from '../../src/planner/store.ts'

const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
const name = (id: string) => destById(id)?.name ?? id
const base = defaultPrefs()
const cols = ['route_id', 'start_city', 'destination', 'stops_in_order', 'distance_km', 'riding_time_min', 'riding_time', 'total_time_with_stops_h', 'riding_days',
  'difficulty_csv', 'best_season', 'corridor', 'theme', 'itinerary_0700', 'legs', 'long_way_round_legs', 'rerouted_for_two_wheelers', 'approximate_locations', 'location_sources']
console.log(cols.join(','))
for (const r of libraryRoutes()) {
  const { plan, summary } = itineraryFor(r, base, '07:00')
  const t = new Map<string, { arrive: number; depart: number; day: number }>()
  for (const x of summary.timings) if (!t.has(x.pointId)) t.set(x.pointId, x)
  const itin = plan.points.map((p, i) => { const x = t.get(p.id)!; return `${name(p.destId)} ${i === 0 ? 'dep ' + fmtClock(x.depart) : 'arr ' + fmtClock(x.arrive)}${x.day > 1 ? ` (day ${x.day})` : ''}` }).join(' > ')
  const legs = r.legs.map((l) => `${name(l.from)}>${name(l.to)}: ${l.km.toFixed(1)} km, ${l.minutes} min${l.roads.length ? ` via ${l.roads.slice(0, 2).join('/')}` : ''}`).join(' | ')
  const lwr = r.legs.filter((l) => l.longWayRound).map((l) => `${name(l.from)}>${name(l.to)} ${l.km.toFixed(0)} km road vs ${l.straightKm.toFixed(0)} km straight`).join(' | ')
  const rer = r.legs.filter((l) => l.via.length).map((l) => `${name(l.from)}>${name(l.to)} via ${l.via.join('/')}`).join(' | ')
  const h = Math.floor(r.minutes / 60), m = r.minutes % 60
  console.log([r.id, name(r.city), name(destinationOf(r)), [r.city, ...r.stops].map(name).join(' > '), r.km.toFixed(1), r.minutes, `${h}h ${m}m`, summary.totalHours.toFixed(1), summary.days.length,
    r.difficulty, r.season, r.corridor, r.theme, itin, legs, lwr, rer, r.approximate.map(name).join(' | '),
    r.stops.map((s) => `${name(s)}: ${PLACE_META[s]?.conf}`).join(' | ')].map(q).join(','))
}
