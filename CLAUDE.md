# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

BikerSpot is a front-end-only clickable prototype (React 19 + Vite + Tailwind v4 + zustand + react-router v7). There is no backend: all data is sample data, and all state persists in the browser's `localStorage`. Auth, payments, moderation, ride verification, routing and "AI" planning are all simulated client-side. Demo login: `neelrides` / `ride1234`.

## Commands

```bash
npm install
npm run dev         # http://localhost:5173
npm run typecheck   # tsc --noEmit
npm test            # node:test suites (no test framework dependency)
npm run build       # tsc -b && vite build
```

Android app (Capacitor, wraps the built `dist/` web app):

```bash
npm run android:sync   # build web app + copy into android/ (run after any web change)
npm run android:open   # sync, then open in Android Studio to run on a device/emulator
npm run ios:open       # same for iOS (Mac + Xcode only; Swift Package Manager, no CocoaPods)
```

The Android SDK is not reachable from cloud sessions, so APKs are built by `.github/workflows/android.yml` (typecheck, tests, then `assembleDebug`; the APK is uploaded as the `bikerspot-debug-apk` artifact). `assets/` holds the icon/splash sources; regenerate Android resources with `npx @capacitor/assets generate --android`.

Run a single test file or filter by test name:

```bash
node --import ./scripts/ts-resolve.mjs --test src/planner/engine.test.ts
node --import ./scripts/ts-resolve.mjs --test --test-name-pattern="seat" src/booking/service.test.ts
```

Tests run on Node's built-in TypeScript type-stripping (Node 22+). `scripts/ts-resolve.mjs` is a loader hook that resolves the app's extensionless relative imports, so tests can import real modules and stores. The `npm test` script **lists each test file explicitly**, so add any new `*.test.ts` file to that list in `package.json`. Because tests use type stripping, test-imported code must avoid TS-only runtime syntax such as `enum`, `namespace` and constructor parameter properties.

## Architecture

- `src/App.tsx` holds every route. All routes except `/login` and `/register` render inside `ProtectedLayout` (`src/components/Layout.tsx`), which provides the app shell and sidebar.
- **Core app**: `src/pages/` has one file per module (Home, Community, Bikes, Profile, Poster, and so on). `src/data/` holds the sample datasets (destinations/routes, bikes, social). `src/store.ts` is the main persisted zustand store (`bikerspot-prototype-v2`), covering auth, rides, garage, posts and notifications. Stats, stamps and badges are *derived* from ride records rather than stored.
- **Feature modules** (`src/booking/` for Book Rides and `src/planner/` for the AI Ride Planner) are self-contained. Each one has its own `types.ts`, pure logic files, its own persisted store (`bikerspot-bookings-v1`, `bikerspot-planner-v1`), plus `ui/` and `pages/`. They read the core `useStore` for the current user but never modify the core store's shape. Follow this pattern for new modules.
- **Pure logic is separated from UI and stores** so it can be unit-tested: `booking/service.ts` handles pricing, seat availability, booking/cancel and refunds, and `booking/search.ts` handles search. `planner/engine.ts` covers route generation and itinerary building, `refine.ts` turns plain-language instructions into preference changes, and `meetup.ts` contains the Meet-in-the-Middle solver.
- **Swappable seams for future production work**: `booking/payment.ts` (the `PaymentProvider` interface plus a mock) and `planner/provider.ts` (the `PlannerProvider`). Today the planner provider wraps the offline rule engine. A real AI provider would run server-side, and its output would be checked with `validatePlan`. The UI reads `provider.kind` and `provider.liveRouting` to label itself.
- `src/native.ts` is the only Capacitor-specific code (Android back button). The app draws under the iPhone notch/home bar (`viewport-fit=cover`); top-of-screen UI needs `env(safe-area-inset-top)` padding, as in the Layout header and Auth screen. Guard any native API with `Capacitor.isNativePlatform()` so the web build keeps working. Inside the app, `location.origin` is `https://localhost`, so links built from it (e.g. "copy link" share buttons) are not shareable there.
- Route detail pages (`/explore/:id`) and the Bike Passport (`/explore/passport`) still live in `src/pages/Explore.tsx`. The planner at `/explore` replaced the old Explore search page.
- Maps are schematic SVG, not a map library. Distances come from the curated sample route library when it has the pair; otherwise `planner/geo.ts` uses a straight-line distance times a road factor and labels the result as an estimate.
- Styling uses Tailwind v4 with design tokens defined in `@theme` in `src/index.css` (for example `bg`, `surface`, `ink`, `mute`, `accent`, `good`, `warn`, `bad`). Use these tokens rather than raw colors.

## Conventions specific to this prototype

- **Be honest about simulated data.** Sample data is labelled as sample, the planner is labelled rule-based rather than AI, estimates are labelled as estimates, and hand-logged rides are always `Manual · unverified`. Unknown places are rejected rather than invented. Keep these labels when changing the UI or logic.
- If you change the shape of a persisted store, handle older saved state. For example, `planner/store.ts` fills missing prefs fields from the defaults.
- Images go in `public/images/` using the names in `public/images/README.txt`. Illustrated placeholders are used whenever a file is missing.
