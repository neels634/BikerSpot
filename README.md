# BikerSpot — clickable UI prototype

Front-end-only prototype of the BikerSpot Master PRD (Home, Community, Explore + Bike Passport, Bikes, Profile, Poster studio).
All data is sample data held in the browser (`localStorage`); there is no backend.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build
```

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
