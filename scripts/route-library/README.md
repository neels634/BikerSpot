# Route library import pipeline

Turns `input/bikerspot_1000_motorcycle_routes.csv` (1,000 routes from Pune, Mumbai and Nashik, no distances) into the
generated TypeScript data in `src/data/library/` (`places.ts`, `legs.ts`, `routes.ts`). Never edit those files by hand —
change the inputs or scripts and regenerate.

```
input CSV ──► geocode.py ──► data/geocoded.json ──► build_places.py ──► data/places.json
                                                                    │
                         data/vias.json (bike-legal via points) ────┤
                                                                    ▼
                                                      route.py ──► data/legs.json ──► gen_ts.py ──► src/data/library/*.ts
```

| Step | What it does | External service |
|---|---|---|
| `geocode.py` | One hand-written query list per CSV place, bounded to the Maharashtra/Saputara box. Confidence per place: `exact` (named feature), `anchor` (vague CSV area pinned to nearest named village/town), `region` (not in OSM — pinned to a neighbour). | OSM Nominatim (1 req/s) |
| `build_places.py` | Merges geocoded places with the 27 prototype destinations into one id-keyed list. | — |
| `route.py` | Road distance/time matrix for all places (table service), then turn-by-turn checks of every library leg and every pair that could cross a road closed to two-wheelers; violating legs are re-routed through via points in `vias.json`. | OSRM public demo (≤1 req/s) |
| `gen_ts.py` | Writes the TypeScript data, derives category/traits/notes/fuel towns for new places. | — |
| `shapes.py` | Road lines for the map (`public/geo/leg-shapes.json`): every checked leg through the same via points, plus the extra planner legs in `data/planner-legs.json` (each checked against `BANNED` by road name; legs on restricted roads or whose length disagrees with `legs.json` by more than 2 % are left out and drawn as labelled straight lines). Lines simplified to ~30 m. | OSRM public demo (≤1 req/s) |

```bash
cd scripts/route-library
export BIKERSPOT_CONTACT="you@example.com"   # Nominatim policy requires a contact
python3 geocode.py data/geocoded.json                      # only re-queries places missing from the file
python3 build_places.py data/geocoded.json ../../src/data/destinations.ts data/places.json
python3 route.py data/places.json input/bikerspot_1000_motorcycle_routes.csv data/vias.json data/legs.json
python3 gen_ts.py data/places.json data/legs.json input/bikerspot_1000_motorcycle_routes.csv ../../src/data/library
python3 shapes.py data/places.json data/legs.json data/vias.json data/shapes.cache.json ../../public/geo/leg-shapes.json data/planner-legs.json
cd ../.. && npm test
```

## Known limitations (read before trusting a number)

- **Car profile.** OSRM's public server only has a car profile and cannot exclude motorways, so two-wheeler legality is
  enforced by road-name matching (`BANNED` in `route.py`: Mumbai–Pune Expressway, Atal Setu, Eastern Freeway, sea links,
  Samruddhi, Mumbai Coastal Road). Verify that list periodically — rules change.
- **Times are engine drive times** with no traffic and no stops. Group motorcycle pace on ghats is usually slower.
- **City reference points:** Pune = Shivajinagar, Mumbai = Dadar, Nashik = city centre. Distances "from Mumbai" are from Dadar.
- **6 region-level pins** (Umbrella Falls, Randha Falls, Vihigaon, Dugarwadi, Gangapur backwaters, Koyna backwaters
  viewpoint) share coordinates with a neighbouring place; legs between them show as "same area". Verify on the ground.
- **13 prototype destinations** not in the CSV (Raigad, Tarkarli, …) keep their approximate 2-decimal coordinates.
- **6 planner-only pairs** (Bhimashankar ↔ Konkan belt) could not be routed without the Expressway; the planner warns on them.
- The OSRM demo server is for light use. Production should run its own OSRM/Valhalla with a motorcycle profile or use a
  licensed routing API on the backend.

Data © OpenStreetMap contributors (ODbL). Kaas Plateau coordinates from Wikipedia; Thoseghar from Wikidata Q7796893.
