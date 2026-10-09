# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

BikerSpot is a prototype (React 19 + Vite + Tailwind v4 + zustand + react-router v7). **Accounts and the Community are real**, backed by Supabase (Auth + Postgres via `@supabase/supabase-js`); there is no other server code. Everything else is sample data persisted in `localStorage`, and payments, moderation, ride verification, routing and "AI" planning are simulated client-side. There is no demo login: riders sign up with email and password.

## Commands

```bash
npm install
npm run dev         # http://localhost:5173
npm run typecheck   # tsc --noEmit
npm test            # node:test suites (no test framework dependency)
npm run build       # tsc -b && vite build
npm run test:db     # RLS/security tests through the real API; needs SUPABASE_URL + SUPABASE_ANON_KEY
```

The app reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the committed `.env`, which points at the production project (`jzjcdlohbvcycatjrfek`). `.env.local` (gitignored) overrides it; use that to point at the local stack, and never run `npm run test:db` against production. Without these values the login page shows a setup notice. supabase.co and Docker are not reachable from cloud sessions, so `scripts/local-supabase/up.sh` runs a local stack instead: Postgres 16, PostgREST and Supabase Auth binaries downloaded from GitHub, plus a proxy on `:54321`. It applies `supabase/migrations` and `supabase/seed.sql` on first start, auto-confirms sign-ups, saves outgoing emails (password resets) to `/tmp/bikerspot-mail/*.eml`, and prints the `VITE_*` values. Run `up.sh --reset` after changing a migration.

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
- **Core app**: `src/pages/` has one file per module (Home, Community, Bikes, Profile, Poster, and so on). `src/data/` holds the sample datasets (destinations/routes, bikes). `src/store.ts` is the main persisted zustand store (`bikerspot-prototype-v2`). It mirrors the signed-in rider (`session` is the username, plus `userId`), caches the rider's rides (`rides`, filled from the backend by `src/rides/sync.ts`), and holds device-only data: garage, highlights, saved items and notifications. `owner` records which rider that data belongs to, and it is wiped when a different rider signs in. Stats, stamps and badges are *derived* from ride records rather than stored. Booking and planner tests import this store, so it must not import Supabase code (which needs Vite's `import.meta.env`).
- **Backend**: `src/backend/supabase.ts` is the single client (`backendReady`, `friendlyError`; `detectSessionInUrl` is on so email links sign riders in). `src/backend/auth.ts` listens to Supabase auth, loads the `profiles` row into the store, and handles sign-up (username in user metadata; a DB trigger creates the profile), sign-in, sign-out, profile saving (`saveProfile`) and password reset (`/forgot-password` emails a link to `/reset-password`; a `PASSWORD_RECOVERY` session sets `useAuth().recovery`, and `RecoveryRedirect` in `App.tsx` sends the rider to choose a new password).
- **Profiles** (`src/profile/`): `fields.ts` has the choices and `validateProfile` (mirrors the DB checks, unit-tested), `avatar.ts` turns a picked image into a 160 px JPEG data URL (stored in `profiles.avatar_url`; no Storage bucket yet), and `ProfileForm.tsx` is the form shared by `/welcome` (`src/pages/Welcome.tsx`) and the Edit profile dialog. New riders have `profiles.onboarded = false`; `ProtectedLayout` sends them to `/welcome` until they save or skip. `Avatar` takes `src`; community author selects include `avatar_url`.
- **Ride log** (`src/rides/`): `api.ts` loads, logs and deletes rides, and `map.ts` has the pure row mapping and validation (unit-tested). `sync.ts` loads the signed-in rider's rides into the core store and uploads, once, any rides that only existed on the device (non-UUID ids), remapping highlight links. Ride `verification` is never written by the app; RLS decides visibility (public, followers, private). `ProtectedLayout` waits for `useAuth().ready`. The schema and all security rules live in `supabase/migrations/`. Clients get **column-level grants** only, so ids, owners, slugs, categories and counters (`like_count`, `comment_count`, `member_count`, kept up by triggers) can't be written by the app. Add a new migration file for schema changes rather than editing the applied one. Hosted Supabase can't be reached from here, so the user applies migrations in the SQL Editor.
- **Community module** (`src/community/`): `api.ts` makes every backend call (it throws `Error`s with rider-friendly messages). `feed.ts` holds the pure helpers (row mapping, tabs, sidebar grouping, `searchTerm` escaping for PostgREST filters) and is unit-tested. `store.ts` is a non-persisted cache of posts by id, likes, memberships and follows, with optimistic likes and follows. It reloads on sign-in, and `feedVersion` bumps make open feeds refetch. `hooks.ts` `useFeed` paginates by `created_at`, and `ui.tsx` has `PostCard` and `FeedList`. Communities are addressed by `slug` in URLs (`/community/:slug`). Private communities' names are visible to everyone, but their posts and members are visible only to active members.
- **Book Rides** (`src/booking/`) is backed by Supabase: organizers, tours (`tours` + `tour_departures`, seat counts in `seats_booked` kept by a trigger) and `bookings`. Clients never write `bookings`; the security-definer functions `create_booking`, `cancel_booking` and `cancel_tour` do, re-checking everything and pricing from the tour. `service.ts` `quote()` and the refund tiers in `cancellationQuote()` are UI previews that must stay in step with those functions (a unit test pins the same total as the DB test). `api.ts` makes the calls, `map.ts` maps rows (pure, tested), `store.ts` caches them (wishlist/recent persisted locally), and `BookNav` triggers loading. Payment is still the mock `PaymentProvider`.
- **Feature modules** (`src/booking/` for Book Rides and `src/planner/` for the AI Ride Planner) are self-contained. Each one has its own `types.ts`, pure logic files, its own persisted store (`bikerspot-bookings-v1`, `bikerspot-planner-v1`), plus `ui/` and `pages/`. They read the core `useStore` for the current user but never modify the core store's shape. Follow this pattern for new modules.
- **Pure logic is separated from UI and stores** so it can be unit-tested: `booking/service.ts` handles price/refund previews and rider validation, and `booking/search.ts` handles search. `planner/engine.ts` covers route generation and itinerary building, `refine.ts` turns plain-language instructions into preference changes, and `meetup.ts` contains the Meet-in-the-Middle solver.
- **Swappable seams for future production work**: `booking/payment.ts` (the `PaymentProvider` interface plus a mock) and `planner/provider.ts` (the `PlannerProvider`). Today the planner provider wraps the offline rule engine. A real AI provider would run server-side, and its output would be checked with `validatePlan`. The UI reads `provider.kind` and `provider.liveRouting` to label itself.
- `src/native.ts` is the only Capacitor-specific code (Android back button). The app draws under the iPhone notch/home bar (`viewport-fit=cover`); top-of-screen UI needs `env(safe-area-inset-top)` padding, as in the Layout header and Auth screen. Guard any native API with `Capacitor.isNativePlatform()` so the web build keeps working. Inside the app, `location.origin` is `https://localhost`, so links built from it (e.g. "copy link" share buttons) are not shareable there.
- Route detail pages (`/explore/:id`) and the Bike Passport (`/explore/passport`) still live in `src/pages/Explore.tsx`. The planner at `/explore` replaced the old Explore search page.
- Maps are schematic SVG, not a map library. Leg distances/times come from the generated road matrix (`src/data/library/legs.ts`, looked up via `data/library/lookup.ts`) with basis `routed`; the curated sample route and then a labelled straight-line estimate are fallbacks only for places outside the matrix.
- **Route library** (`planner/library.ts`, pages in `planner/pages/LibraryPages.tsx`, lazy-loaded): 1,000 CSV routes; distances are derived from the matrix at runtime, never stored per route. `src/data/library/{places,legs,routes}.ts` are GENERATED by `scripts/route-library/` — do not edit by hand; adding a place means re-running the pipeline.
- `PLANNER_EXCLUDED` (catalog.ts) keeps the ferry point and region-level pins out of automatic planner suggestions.
- Styling uses Tailwind v4 with design tokens defined in `@theme` in `src/index.css` (for example `bg`, `surface`, `ink`, `mute`, `accent`, `good`, `warn`, `bad`, plus tints such as `accent-soft`, `good-soft`/`good-ink`, `warn-soft`/`warn-ink`, `bad-soft`, `info-soft`/`info-ink`, `panel`). Use these tokens rather than raw colors — **dark mode only works through them**.
- **Dark mode**: `src/theme.ts` holds the device-level setting (`light` | `dark` | `system`, key `bikerspot-theme-v1`, deliberately outside the core store so it survives rider switches and "Clear device data"). It sets `<html data-theme>`; `:root[data-theme="dark"]` in `index.css` redefines the token values. An inline script in `index.html` applies the saved theme before first paint. Layout uses the dark chrome on every route when dark mode is on. The toggle lives in Settings. Never hard-code light colours (`bg-white`, `bg-[#…]` pastels) on themed surfaces; add a token instead. Colours on always-dark chrome (Profile badges) and map data colours are exempt.

## Conventions specific to this prototype

- **Never put sample people, posts, member counts, operators, tours, ratings or bookings back into the app.** Community and Book Rides content comes from the database. Starter communities belong in `supabase/seed.sql` with zero members, labelled as rider-run (not affiliated with the brand).
- **Be honest about simulated data.** Sample data is labelled as sample, the planner is labelled rule-based rather than AI, estimates are labelled as estimates, and hand-logged rides are always `Manual · unverified`. Unknown places are rejected rather than invented. Keep these labels when changing the UI or logic.
- If you change the shape of a persisted store, handle older saved state. For example, `planner/store.ts` fills missing prefs fields from the defaults.
- Keep data provenance visible: routed vs estimate labels, ≈ for approximate place pins, and "engine time, no traffic" on times.
- Images go in `public/images/` using the names in `public/images/README.txt`. Illustrated placeholders are used whenever a file is missing.
