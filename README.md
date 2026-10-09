# BikerSpot — clickable UI prototype

Front-end-only prototype of the BikerSpot Master PRD (Home, Community, AI Ride Planner + Bike Passport, Bikes, Profile, Poster studio).
All data is sample data held in the browser (`localStorage`); there is no backend.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build
```

**Android app.** The same code ships as an Android app via Capacitor (`android/`). Install Android Studio, then run `npm run android:open` and press Run.
Or download a ready-built debug APK from the **Android APK** workflow run on GitHub (Actions tab → latest run → `bikerspot-debug-apk`).

Demo account: `neelrides` / `ride1234` (or register a new one — accounts live only in this browser).

## What is mocked
- Maps are schematic SVG (production: MapLibre + licensed tiles/routing). Distances/durations are sample estimates.
- Bike specs and prices are approximate sample data.
- Auth, moderation, notifications and ride verification are simulated client-side. Rides logged by hand are always `Manual · unverified`.

## Layout
- `src/data/` sample destinations, routes, bikes, communities, posts
- `src/store.ts` persisted state + derived stats/stamps/badges (computed from ride records)
- `src/pages/` one file per module; `src/components/` shared shell, cards, map

## Imagery
The hero banners and sidebar art are illustrated placeholders (no photos are bundled). Drop JPGs into `public/images/` using the
names in `public/images/README.txt` and they replace the illustrations automatically. Brand logos are monogram badges, not trademarked artwork.

## Book Rides module

Motorcycle tour discovery and booking, added to the existing app (sidebar item **Book Rides**, routes under `/book-rides`).

```
src/booking/
  types.ts        domain types
  data.ts         SAMPLE operators, rides, departures, categories (all clearly labelled sample data)
  service.ts      pure booking rules: pricing, validation, seat availability, create/cancel booking, refunds
  search.ts       pure search / filter / sort
  payment.ts      PaymentProvider interface + mock provider (kept separate from booking logic)
  store.ts        separate persisted zustand store (bookings, wishlist, organizer profiles + rides)
  ui.tsx          shared components (RideCard, BookPage, ...)
  pages/          Discover, RideDetail, BookFlow, MyBookings (+ BookingDetail), Organizer, RideForm
  *.test.ts       node:test suites
```

Commands: `npm run dev`, `npm run typecheck`, `npm test` (Node's built-in runner, no extra dependencies), `npm run build`.
No environment variables are required. There is no backend, database or payment gateway: everything is stored in the browser.
Production work needed: move `service.ts` behind an API with real transactions, add a payment gateway behind `PaymentProvider`,
and add organizer approval / roles.


## AI Ride Planner module

Replaces the old Explore search page (sidebar item **AI Ride Planner**, route `/explore`). Riders set preferences, generate up to three
alternatives (Scenic / Balanced / Fastest), explore them on the map, edit a day-by-day itinerary, refine the plan in plain words, then save or share it.
The route detail pages (`/explore/:id`) and Bike Passport (`/explore/passport`) are unchanged and still live in `src/pages/Explore.tsx`.

```
src/planner/
  types.ts        domain types
  catalog.ts      option lists + curated place tags (sample metadata, derived from the destination descriptions)
  geo.ts          place matching and leg distances (curated sample routes, else straight-line x road factor, always labelled)
  engine.ts       rule-based route generation, itinerary summary (days, ETAs, fuel/food advice, warnings) and edit helpers
  refine.ts       plain-language instruction -> preference changes
  provider.ts     PlannerProvider seam; the prototype provider wraps engine.ts (swap in a server-backed AI provider here)
  meetup.ts       Meet-in-the-Middle solver: fair meetup spot, per-rider departure times, simulated-disruption replanning
  compare.ts      share.ts  format.ts   pure helpers
  store.ts        separate persisted zustand store (last preferences, saved routes)
  ui/ pages/      PlannerPage, PrefsForm, PlannerMap, Itinerary, Refine, Connect (Book Rides / Passport / curated routes), Saved
  engine.test.ts  meetup.test.ts   node:test suites (run with npm test)
```

**What is real and what is simulated**
- The planner is **rule-based, not an AI model**, and uses **no live routing, traffic, toll or road-condition data**. Every plan is labelled as a prototype.
- Places come from the app's own sample destination dataset (~28 Maharashtra places); unknown places are rejected rather than invented.
- Distances/durations use the sample route library where it has the pair, otherwise a labelled estimate. Fuel and food suggestions are town-level advice, not venue data.
- Saved routes live in `localStorage` (key `bikerspot-planner-v1`) and are not synced across devices.
- No environment variables or API keys are needed. To add a real AI provider, implement `PlannerProvider` on a server (keys stay server-side), validate its output with `validatePlan`, and replace leg numbers with a routing API.

**Meet-up tab (Meet-in-the-Middle).** Riders starting in different places get one fair meetup spot plus a timed departure for each rider so everyone arrives together.
The solver scores spots on the longest and most uneven ride, bike range, experience and wanted features. A "simulate a disruption" panel (rider late / spot closed / heavy rain on ghats)
produces up to two proposals that the lead rider must approve before the plan changes. Disruptions are **simulated**; in production they would come from live weather and road-closure data.
