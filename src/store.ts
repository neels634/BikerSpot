import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Ride, Verification } from './data/types'
import { routeById } from './data/destinations'
import { achievements } from './data/bikes'

export interface Highlight { kind: 'best' | 'worst' | 'dream'; title: string; description: string; location?: string; rideId?: string }
export interface BikePhoto { path: string; src?: string }
export interface GarageEntry {
  id: string; bikeId: string; status: 'owned' | 'ridden' | 'dream'; year?: number; nickname?: string; mods?: string
  /** The rider's own photos of this bike (up to 6, the first is the cover): paths in the private ride-photos bucket,
   *  each with a signed link to show it (refreshed on every sync; links expire, so the UI falls back to the model
   *  artwork when one fails to load). */
  photos?: BikePhoto[]
}
export interface Notice { id: string; type: string; text: string; link: string; at: number; read: boolean }

export interface ProfileData {
  displayName: string
  bio: string
  location: string
  about: string
  // Public details from the backend profile (see src/profile/fields.ts)
  avatarUrl?: string | null
  ridingSince?: number | null
  ridingStyle?: string
  interests?: string[]
  bike?: string
  /** Who can see the garage, highlights and photos. Stored in the backend (profiles.profile_visibility). */
  visibility: 'public' | 'followers' | 'private'
  highlights: Highlight[]
  /** `path` is the file in Storage; `src` a signed link to it (or a data URL for photos not uploaded yet). */
  photos: { id: string; src: string; caption?: string; path?: string }[]
}

/** The signed-in rider as stored in the backend's profiles table. */
export interface SignedInRider {
  id: string; username: string; displayName: string; bio: string; location: string; hue: number
  about: string; avatarUrl: string | null; ridingSince: number | null; ridingStyle: string; interests: string[]; bike: string; onboarded: boolean
}

// Accounts, posts, communities, follows, rides, garage, highlights and photos live in the Supabase backend.
// This store keeps the signed-in rider's identity, a cache of their own data, and device-only data (saved items,
// compare list, achievement notices).
interface State {
  /** Username of the signed-in rider, or null. Set from the backend session by src/backend/auth.ts. */
  session: string | null
  userId: string | null
  /** Avatar colour from the rider's backend profile. */
  hue: number | null
  /** False until a newly signed-up rider has finished (or skipped) "Create your profile". */
  onboarded: boolean
  /** Username the device-only data below belongs to; it is cleared when a different rider signs in. */
  owner: string | null
  profile: ProfileData
  savedRoutes: string[]
  favBikes: string[]
  compare: string[]
  rides: Ride[]
  garage: GarageEntry[]
  /** True once this device's garage/highlights/photos and visibility were reconciled with the backend (src/showcase/sync.ts). */
  showcaseSynced: boolean
  notices: Notice[]
  toast: string | null

  signIn: (r: SignedInRider) => void
  signOut: () => void
  toggleSavedRoute: (id: string) => void
  toggleFavBike: (id: string) => void
  toggleCompare: (id: string) => void
  clearCompare: () => void
  /** Replaces the ride list with the backend's (src/rides/sync.ts). `remap` updates highlight links to uploaded rides. */
  setRides: (rides: Ride[], remap?: Record<string, string>) => void
  /** Adds a ride the backend just saved, and announces any badges it unlocks. */
  addRide: (ride: Ride) => void
  removeRide: (id: string) => void
  updateProfile: (p: Partial<ProfileData>) => void
  /** Replaces cached garage/highlights/photos/visibility with what the backend returned (src/showcase). */
  setShowcase: (p: Partial<Pick<ProfileData, 'highlights' | 'photos' | 'visibility'>> & { garage?: GarageEntry[]; showcaseSynced?: boolean }) => void
  markAllRead: () => void
  markRead: (id: string) => void
  say: (msg: string) => void
  resetDemo: () => void
}

const personal = () => ({
  profile: { displayName: '', bio: '', location: '', about: '', visibility: 'public' as const, highlights: [] as Highlight[], photos: [] as ProfileData['photos'] },
  savedRoutes: [] as string[],
  favBikes: [] as string[],
  compare: [] as string[],
  rides: [] as Ride[],
  garage: [] as GarageEntry[],
  showcaseSynced: false,
  notices: [] as Notice[],
})

const initial = () => ({
  session: null as string | null,
  userId: null as string | null,
  hue: null as number | null,
  onboarded: true,
  owner: null as string | null,
  ...personal(),
  toast: null as string | null,
})

const uid = () => Math.random().toString(36).slice(2, 10)

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initial(),

      signIn: (r) =>
        set((s) => {
          const base = s.owner === r.username ? {} : personal()
          const profile = {
            ...(s.owner === r.username ? s.profile : personal().profile),
            displayName: r.displayName, bio: r.bio, location: r.location, about: r.about,
            avatarUrl: r.avatarUrl, ridingSince: r.ridingSince, ridingStyle: r.ridingStyle, interests: r.interests, bike: r.bike,
          }
          return { ...base, profile, session: r.username, userId: r.id, hue: r.hue, owner: r.username, onboarded: r.onboarded }
        }),
      signOut: () => set({ session: null, userId: null }),

      toggleSavedRoute: (id) =>
        set((s) => {
          const on = s.savedRoutes.includes(id)
          return { savedRoutes: on ? s.savedRoutes.filter((x) => x !== id) : [...s.savedRoutes, id], toast: on ? 'Removed from saved routes' : 'Route saved' }
        }),
      toggleFavBike: (id) =>
        set((s) => {
          const on = s.favBikes.includes(id)
          return { favBikes: on ? s.favBikes.filter((x) => x !== id) : [...s.favBikes, id], toast: on ? 'Removed from favorites' : 'Added to favorites' }
        }),
      toggleCompare: (id) =>
        set((s) => {
          if (s.compare.includes(id)) return { compare: s.compare.filter((x) => x !== id) }
          if (s.compare.length >= 4) return { toast: 'You can compare up to 4 motorcycles' }
          return { compare: [...s.compare, id] }
        }),
      clearCompare: () => set({ compare: [] }),

      setRides: (rides, remap) =>
        set((s) => ({
          rides,
          profile: remap ? { ...s.profile, highlights: s.profile.highlights.map((h) => (h.rideId && remap[h.rideId] ? { ...h, rideId: remap[h.rideId] } : h)) } : s.profile,
        })),
      addRide: (ride) => {
        const before = deriveBadges(get().rides).unlocked
        set((s) => ({ rides: [ride, ...s.rides.filter((r) => r.id !== ride.id)] }))
        const after = deriveBadges(get().rides).unlocked
        const fresh = after.filter((a) => !before.includes(a))
        set((s) => ({
          toast: fresh.length ? `Ride logged — unlocked: ${fresh.map((id) => achievements.find((a) => a.id === id)?.name).join(', ')}` : 'Ride logged (manual — unverified)',
          notices: fresh.length
            ? [
                ...fresh.map((id) => ({ id: uid(), type: 'achievement', text: `Achievement unlocked: ${achievements.find((a) => a.id === id)?.name}`, link: '/profile?tab=badges', at: Date.now(), read: false })),
                ...s.notices,
              ]
            : s.notices,
        }))
      },
      removeRide: (id) => set((s) => ({ rides: s.rides.filter((r) => r.id !== id), toast: 'Ride deleted — statistics updated' })),

      updateProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p }, toast: 'Profile saved' })),
      setShowcase: ({ garage, showcaseSynced, ...profile }) =>
        set((s) => ({
          profile: { ...s.profile, ...profile },
          ...(garage && { garage }),
          ...(showcaseSynced !== undefined && { showcaseSynced }),
        })),

      markAllRead: () => set((s) => ({ notices: s.notices.map((n) => ({ ...n, read: true })) })),
      markRead: (id) => set((s) => ({ notices: s.notices.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
      say: (msg) => set({ toast: msg }),
      resetDemo: () => set((s) => ({ ...personal(), profile: { ...personal().profile, displayName: s.profile.displayName, bio: s.profile.bio, location: s.profile.location } })),
    }),
    {
      name: 'bikerspot-prototype-v2',
      // v3 moved accounts, posts, comments, follows and memberships to the backend; drop the old local copies.
      version: 3,
      migrate: (old) => {
        const { accounts: _a, posts: _p, comments: _c, liked: _l, reposted: _r, following: _f, membership: _m, customCommunities: _cc, ...keep } = old as Record<string, unknown>
        void [_a, _p, _c, _l, _r, _f, _m, _cc]
        return { ...keep, owner: null, userId: null } as unknown as State
      },
      partialize: (s) => {
        const { toast: _t, ...rest } = s
        void _t
        return rest
      },
    },
  ),
)

/* ---------- derived data ---------- */

export const levelRank: Record<Verification, number> = { manual: 0, destination: 1, gps: 2, reviewed: 2 }
export const levelLabel: Record<Verification, string> = {
  manual: 'Manual · unverified',
  destination: 'Destination verified',
  gps: 'GPS recorded',
  reviewed: 'Reviewed',
}

export interface Stamp { destId: string; rideId: string; level: Verification; date: string }

/** Stamps are issued server-side in production; the prototype derives them from valid ride records. */
export function deriveStamps(rides: Ride[]): Stamp[] {
  const map = new Map<string, Stamp>()
  for (const r of rides) {
    if (!r.completed || !r.routeId) continue
    const route = routeById(r.routeId)
    if (!route) continue
    for (const d of [...route.via, route.to]) {
      const prev = map.get(d)
      if (!prev || levelRank[r.verification] > levelRank[prev.level] || (levelRank[r.verification] === levelRank[prev.level] && r.date < prev.date)) {
        map.set(d, { destId: d, rideId: r.id, level: r.verification, date: r.date })
      }
    }
  }
  return [...map.values()]
}

export function deriveStats(rides: Ride[]) {
  const valid = rides.filter((r) => r.completed)
  const totalKm = valid.reduce((a, r) => a + r.km, 0)
  const longest = valid.reduce<Ride | null>((m, r) => (!m || r.km > m.km ? r : m), null)
  const stamps = deriveStamps(rides)
  const byMonth: Record<string, number> = {}
  for (const r of valid) {
    const k = r.date.slice(0, 7)
    byMonth[k] = (byMonth[k] ?? 0) + r.km
  }
  return { count: valid.length, totalKm, avgKm: valid.length ? totalKm / valid.length : 0, longest, destinations: stamps.length, byMonth }
}

export function deriveBadges(rides: Ride[]) {
  const st = deriveStats(rides)
  const progress = (a: (typeof achievements)[number]) => (a.kind === 'rides' ? st.count : a.kind === 'distance' ? st.totalKm : st.destinations)
  return {
    unlocked: achievements.filter((a) => progress(a) >= a.target).map((a) => a.id),
    progress,
  }
}
