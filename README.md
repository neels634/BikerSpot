# BikerSpot

Prototype of the BikerSpot Master PRD (Home, Community, AI Ride Planner + Bike Passport, Bikes, Profile, Poster studio).
**Accounts and the Community are real**, backed by Supabase (see below). Everything else is still sample data held in the browser (`localStorage`).

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build
```

**Web.** Deployed on Vercel from `main`; `vercel.json` sends every path to `index.html` so deep links like `/community/konkan` work on refresh.

**Android app.** The same code ships as an Android app via Capacitor (`android/`). Install Android Studio, then run `npm run android:open` and press Run.
Or download a ready-built debug APK from the **Android APK** workflow run on GitHub (Actions tab → latest run → `bikerspot-debug-apk`).

## Backend (Supabase) setup

Accounts, profiles, communities, posts, replies, likes, follows, reports, notifications, the ride log, garage, ride highlights,
ride photos (Supabase Storage) and Book Rides live in a Supabase project.
The app needs two values: the project URL and its anon (publishable) key. They are committed in `.env` (BikerSpot's
project), so `npm run dev`, builds and the Android APK all use it. The key is meant to be public;
row level security in `supabase/migrations/` decides what each rider can read and write.

Profiles: after signing up, riders land on **Create your profile** (`/welcome`) once: photo, location, bio, About me,
riding since, riding style, bike and interests. They can save it or skip, and change it any time with **Edit Profile**.
The photo is cropped and resized in the browser to a small JPEG (metadata stripped) and stored on the profile row.

Garage, ride highlights and ride photos are saved to the rider's account. Who can see them is the rider's profile
visibility (public, followers only, private). Ride photos are files in the private Storage bucket `ride-photos`
(created by the migration) and are shown through one-hour signed links. Anything a rider had saved only on a device
before this is moved into their account the first time they sign in on that device.

Notifications (likes, replies, follows, private-community join requests and approvals, bookings and cancellations
on your tours, tours you booked being cancelled, organizer verification) are written by database triggers. The app
refreshes them every minute and when it comes back to the foreground.

Organizer verification: anyone can list tours. Organizers can tap **Request verification** (after adding a public
contact) in the organizer dashboard. To see requests and approve one, run this in the SQL Editor:

```sql
select id, name, contact, base, verification_requested_at from organizers
 where verification_requested_at is not null and verified_at is null order by verification_requested_at;

update organizers set verified_at = now() where id = '<organizer id>';
```

The organizer gets a notification, and riders see a **Verified organizer** badge on their rides. Changing the organizer
name or contact removes the badge until it is approved again. To remove it yourself: `update organizers set verified_at = null where id = '…';`

To set up a new project from scratch:

1. Create a free project at [supabase.com](https://supabase.com).
2. In the project's **SQL Editor**, run every file in `supabase/migrations/` in name order (`…_community.sql`, `…_rides.sql`, `…_book_rides.sql`, `…_profile_details.sql`,
   `…_organizer_verification.sql`, `…_notifications.sql`, `…_garage_photos.sql`),
   then (optional) `supabase/seed.sql` for starter brand, model and interest communities (they start empty).
3. **Authentication → Sign In / Providers → Email**: keep it on. "Confirm email" is on by default; riders then confirm by
   email before their first sign-in. In **Authentication → URL Configuration**, set **Site URL** to where the web app is hosted
   and add `https://<your-site>/**` (and `http://localhost:5173/**` for development) under **Redirect URLs**, so
   password-reset links can return to `/reset-password`.
   Supabase's built-in email sender only delivers to your project team's addresses and a few emails per hour; for real riders
   set up custom SMTP under **Authentication → Emails → SMTP Settings** (e.g. Resend, Brevo or Amazon SES).
4. Put the URL and anon key (Project Settings → API) in `.env` (or in `.env.local` to override them on your machine only).

Without these values the app still builds, and the sign-in screen shows a "Backend not connected" notice.

Database security tests (they sign up throwaway users, so use a test project with email confirmation off, never production):
`SUPABASE_URL=... SUPABASE_ANON_KEY=... npm run test:db`. Add `SUPABASE_DB_URL=postgresql://…` to also run the admin
step (approving an organizer) through `psql`. `scripts/local-supabase/up.sh` runs a local stack for this, including Storage.

## What is mocked
- Maps are schematic SVG (production: MapLibre + licensed tiles/routing). Distances/durations are sample estimates.
- Bike specs and prices are approximate sample data.
- Moderation of reports and ride verification are not built yet. Rides logged by hand are always `Manual · unverified`.
- Payments are a mock checkout; no money moves.
- Saved routes, favourite bikes, the compare list and achievement notices are stored on the device only, and are cleared
  when a different rider signs in on it. Everything else a rider creates is in their account.

## Layout
- `src/data/` sample destinations, routes, bikes, communities, posts
- `src/store.ts` persisted state + derived stats/stamps/badges (computed from ride records)
- `src/pages/` one file per module; `src/components/` shared shell, cards, map

## Imagery
The hero banners and sidebar art are illustrated placeholders (no photos are bundled). Drop JPGs into `public/images/` using the
names in `public/images/README.txt` and they replace the illustrations automatically. Brand logos are monogram badges, not trademarked artwork.

## Book Rides module

Motorcycle tour discovery and booking (sidebar item **Book Rides**, routes under `/book-rides`). Organizers, tours,
departures and bookings are real and stored in Supabase; the marketplace starts empty until an organizer lists a ride.
**Payment is still a mock checkout**: no money is charged or refunded, and this is labelled everywhere it appears.

```
src/booking/
  types.ts        domain types
  data.ts         fixed browse metadata: ride categories and destination shortcuts
  service.ts      pure UI rules: price preview, rider validation, refund preview, booking status
  search.ts       pure search / filter / sort
  map.ts          pure row <-> app mapping and the departure diff used when editing a tour
  api.ts          Supabase calls (tours, organizers, bookings via the create_booking / cancel_booking / cancel_tour functions)
  payment.ts      PaymentProvider interface + mock provider (kept separate from booking logic)
  store.ts        cache of tours/organizers/bookings for the signed-in rider; wishlist + recently viewed stay on the device
  ui.tsx          shared components (RideCard, BookPage, Loading, ...)
  pages/          Discover, RideDetail, BookFlow, MyBookings (+ BookingDetail), Organizer, RideForm
  *.test.ts       node:test suites (UI rules); the booking rules themselves are tested in supabase/tests/book_rides.test.ts
```

The database (`supabase/migrations/20261011000000_book_rides.sql`) is authoritative: bookings are written only by
`create_booking`, which locks the departure, re-validates riders, prevents overbooking and duplicates, and computes the price
from the tour; `cancel_booking` applies the tour's refund tiers; `cancel_tour` refunds every booking. Rider details on a booking
are visible only to the rider who booked and the tour's organizer.
Production work still needed: a payment gateway behind `PaymentProvider` (verified server-side before `create_booking`),
organizer verification, reviews, and tour images in Supabase Storage (uploads are currently small resized images stored with the tour).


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


## Route library (1,000 routes) and road-routed distances

Imported from `scripts/route-library/input/bikerspot_1000_motorcycle_routes.csv` (334 Pune, 333 Mumbai, 333 Nashik routes).

- **Pages:** `/explore/routes` (browse by destination or search), `/explore/routes/to/:destId` (every route option to one
  destination, compare shortest / fastest / most stops), `/explore/routes/r/:routeId` (map, timed itinerary, alternatives).
  "Open in AI Ride Planner" (`/explore?route=BSR0001`) loads a route with its exact stop order for editing, saving and sharing.
- **Places:** 104 new destinations geocoded with OpenStreetMap (131 total). Each carries a provenance/confidence flag; anchors
  and region pins are marked ≈ in the UI.
- **Distances:** every pair of places is road-routed (OSRM on OpenStreetMap). Legs on library routes and legs that could cross a
  road closed to two-wheelers were checked turn-by-turn and re-routed via bike-legal roads where needed. The planner and the
  17 original curated routes now use these routed distances instead of straight-line estimates.
- **Times** are engine drive times without traffic or stops; the itinerary engine adds stops, fuel/food and day splits.
- Difficulty and season are shown as given in the CSV; the planner separately rates difficulty for the rider's level.
- Generated data lives in `src/data/library/` — regenerate with the pipeline in `scripts/route-library/` (see its README for limitations).
