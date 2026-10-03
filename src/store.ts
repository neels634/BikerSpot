import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Comment, Community, Post, Ride, Verification } from './data/types'
import { seedComments, seedPosts, notificationsSeed } from './data/social'
import { routeById } from './data/destinations'
import { achievements } from './data/bikes'

const DAY = 86_400_000
const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString()

const seedRides: Ride[] = [
  { id: 'r1', routeId: 'pune-sinhagad', title: 'Sinhagad sunrise', date: iso(3), km: 36, hours: 1.1, bikeId: 'scrambler-400x', verification: 'gps', completed: true, visibility: 'public' },
  { id: 'r2', routeId: 'pune-lonavala', title: 'Lonavala chikki run', date: iso(12), km: 66, hours: 1.9, bikeId: 'scrambler-400x', verification: 'destination', completed: true, visibility: 'public' },
  { id: 'r3', routeId: 'pune-tamhini-mulshi', title: 'Tamhini in the rain', date: iso(24), km: 78, hours: 2.6, bikeId: 'scrambler-400x', verification: 'manual', completed: true, visibility: 'followers' },
  { id: 'r4', routeId: 'pune-mahabaleshwar', title: 'Strawberries & Table Land', date: iso(41), km: 120, hours: 3.8, bikeId: 'scrambler-400x', verification: 'gps', completed: true, visibility: 'public' },
  { id: 'r5', routeId: 'mumbai-alibag', title: 'Alibag with the crew', date: iso(70), km: 95, bikeId: 'scrambler-400x', verification: 'manual', completed: true, visibility: 'public' },
  { id: 'r6', routeId: 'pune-raigad', title: 'Raigad ropeway day', date: iso(96), km: 128, hours: 4, bikeId: 'scrambler-400x', verification: 'destination', completed: true, visibility: 'public' },
]

export interface Highlight { kind: 'best' | 'worst' | 'dream'; title: string; description: string; location?: string; rideId?: string }
export interface GarageEntry { id: string; bikeId: string; status: 'owned' | 'ridden' | 'dream'; year?: number; nickname?: string; mods?: string }
export interface Notice { id: string; type: string; text: string; link: string; at: number; read: boolean }

export interface ProfileData {
  displayName: string
  bio: string
  location: string
  about: string
  visibility: 'public' | 'followers' | 'private'
  highlights: Highlight[]
  photos: { id: string; src: string; caption?: string }[]
}

interface Account { password: string; displayName: string }

interface State {
  session: string | null
  accounts: Record<string, Account>
  profile: ProfileData
  posts: Post[]
  comments: Record<string, Comment[]>
  liked: string[]
  reposted: string[]
  following: string[]
  membership: Record<string, 'active' | 'pending'>
  customCommunities: Community[]
  savedRoutes: string[]
  favBikes: string[]
  compare: string[]
  rides: Ride[]
  garage: GarageEntry[]
  notices: Notice[]
  toast: string | null

  login: (u: string, p: string) => string | null
  register: (u: string, p: string, name: string) => string | null
  logout: () => void
  addPost: (p: { content: string; communityId?: string; routeId?: string; type?: Post['type'] }) => void
  deletePost: (id: string) => void
  toggleLike: (id: string) => void
  toggleRepost: (id: string) => void
  addComment: (postId: string, content: string) => void
  toggleFollow: (u: string) => void
  joinCommunity: (c: Community) => void
  leaveCommunity: (id: string) => void
  createCommunity: (c: Omit<Community, 'id' | 'members' | 'owner' | 'custom' | 'hue'>) => string
  toggleSavedRoute: (id: string) => void
  toggleFavBike: (id: string) => void
  toggleCompare: (id: string) => void
  clearCompare: () => void
  addRide: (r: Omit<Ride, 'id' | 'verification' | 'completed'> & { completed?: boolean }) => void
  deleteRide: (id: string) => void
  updateProfile: (p: Partial<ProfileData>) => void
  addGarage: (g: Omit<GarageEntry, 'id'>) => void
  removeGarage: (id: string) => void
  markAllRead: () => void
  markRead: (id: string) => void
  say: (msg: string) => void
  resetDemo: () => void
}

const initial = () => ({
  session: null as string | null,
  accounts: { neelrides: { password: 'ride1234', displayName: 'Neel Chandel' } } as Record<string, Account>,
  profile: {
    displayName: 'Neel Chandel',
    bio: 'Rider | Explorer | Learner. Mountains, curvy roads and good company. Always up for a ride!',
    location: 'Pune, Maharashtra',
    about: 'Started riding in 2019 on a borrowed Splendor. Now I chase Sahyadri forts and monsoon passes on weekends. Favourite destinations: Sinhagad, Tamhini, Harihareshwar. Dream: Pune to Spiti in one go.',
    visibility: 'public' as const,
    highlights: [
      { kind: 'best' as const, title: 'Mahabaleshwar in first light', description: 'Left Pune at 4am, hit Panchgani as the fog lifted. Empty roads and hot tea at Table Land.', location: 'Mahabaleshwar', rideId: 'r4' },
      { kind: 'worst' as const, title: 'Tamhini in a downpour', description: 'Visibility near zero and leeches at the chai stop. Learned to carry a spare visor.', location: 'Tamhini Ghat', rideId: 'r3' },
      { kind: 'dream' as const, title: 'Pune to Spiti', description: 'Two weeks, one bike, high passes — planning for next summer.', location: 'Spiti Valley' },
    ],
    photos: [] as { id: string; src: string; caption?: string }[],
  },
  posts: seedPosts,
  comments: seedComments,
  liked: [] as string[],
  reposted: [] as string[],
  following: ['aarav.rides', 'sahyadri_sam'],
  membership: { scrambler400x: 'active', 'western-ghats': 'active', konkan: 'active' } as Record<string, 'active' | 'pending'>,
  customCommunities: [] as Community[],
  savedRoutes: ['pune-ganpatipule'],
  favBikes: ['himalayan-450'],
  compare: [] as string[],
  rides: seedRides,
  garage: [
    { id: 'g1', bikeId: 'scrambler-400x', status: 'owned' as const, year: 2024, nickname: 'Scrappy', mods: 'Crash guard, touring screen' },
    { id: 'g2', bikeId: 'himalayan-450', status: 'dream' as const },
  ],
  notices: notificationsSeed.map((n) => ({ id: n.id, type: n.type, text: n.text, link: n.link, at: Date.now() - n.ago, read: n.id === 'n4' || n.id === 'n5' })),
  toast: null as string | null,
})

const uid = () => Math.random().toString(36).slice(2, 10)

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initial(),

      login: (u, p) => {
        const key = u.trim().toLowerCase()
        const acc = get().accounts[key]
        if (!acc || acc.password !== p) return 'Invalid username or password.'
        set({ session: key })
        return null
      },
      register: (u, p, name) => {
        const key = u.trim().toLowerCase()
        if (!/^[a-z0-9_.]{3,20}$/.test(key)) return 'Username must be 3–20 characters: letters, numbers, dot or underscore.'
        if (p.length < 8) return 'Password must be at least 8 characters.'
        if (!name.trim()) return 'Display name is required.'
        if (get().accounts[key]) return 'That username is already taken.'
        set((s) => ({
          accounts: { ...s.accounts, [key]: { password: p, displayName: name.trim() } },
          session: key,
          profile: { ...s.profile, displayName: name.trim(), bio: '', about: '', highlights: [], photos: [], location: '' },
          rides: key === 'neelrides' ? s.rides : [],
          garage: [],
          posts: s.posts,
          following: [],
          membership: {},
          savedRoutes: [],
          favBikes: [],
        }))
        return null
      },
      logout: () => set({ session: null }),

      addPost: ({ content, communityId, routeId, type }) =>
        set((s) => ({
          posts: [
            { id: uid(), author: s.session ?? 'neelrides', communityId, routeId, type: type ?? (routeId ? 'route' : 'text'), content, createdAt: Date.now(), likes: 0, reposts: 0, commentCount: 0 },
            ...s.posts,
          ],
          toast: 'Posted',
        })),
      deletePost: (id) => set((s) => ({ posts: s.posts.filter((p) => p.id !== id), toast: 'Post deleted' })),
      toggleLike: (id) =>
        set((s) => {
          const on = s.liked.includes(id)
          return { liked: on ? s.liked.filter((x) => x !== id) : [...s.liked, id] }
        }),
      toggleRepost: (id) =>
        set((s) => {
          const on = s.reposted.includes(id)
          return { reposted: on ? s.reposted.filter((x) => x !== id) : [...s.reposted, id], toast: on ? 'Repost removed' : 'Reposted to your followers' }
        }),
      addComment: (postId, content) =>
        set((s) => ({
          comments: { ...s.comments, [postId]: [...(s.comments[postId] ?? []), { id: uid(), author: s.session ?? 'neelrides', content, createdAt: Date.now() }] },
          posts: s.posts.map((p) => (p.id === postId ? { ...p, commentCount: p.commentCount + 1 } : p)),
        })),
      toggleFollow: (u) =>
        set((s) => {
          const on = s.following.includes(u)
          return { following: on ? s.following.filter((x) => x !== u) : [...s.following, u], toast: on ? `Unfollowed @${u}` : `Following @${u}` }
        }),

      joinCommunity: (c) =>
        set((s) => {
          if (c.visibility === 'private') return { membership: { ...s.membership, [c.id]: 'pending' }, toast: 'Join request sent to the group admins' }
          return { membership: { ...s.membership, [c.id]: 'active' }, toast: `Joined ${c.name}` }
        }),
      leaveCommunity: (id) =>
        set((s) => {
          const m = { ...s.membership }
          delete m[id]
          return { membership: m, toast: 'Left community' }
        }),
      createCommunity: (c) => {
        const id = `${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${uid().slice(0, 4)}`
        const hue = Math.floor(Math.random() * 360)
        set((s) => ({
          customCommunities: [{ ...c, id, members: 1, owner: s.session ?? 'neelrides', custom: true, hue }, ...s.customCommunities],
          membership: { ...s.membership, [id]: 'active' },
          toast: `${c.name} created`,
        }))
        return id
      },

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

      addRide: (r) => {
        const before = deriveBadges(get().rides).unlocked
        set((s) => ({
          // Manually entered rides are always "manual" — never GPS verified.
          rides: [{ ...r, id: uid(), verification: 'manual' as Verification, completed: r.completed ?? true }, ...s.rides],
        }))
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
      deleteRide: (id) => set((s) => ({ rides: s.rides.filter((r) => r.id !== id), toast: 'Ride deleted — statistics updated' })),

      updateProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p }, toast: 'Profile saved' })),
      addGarage: (g) => set((s) => ({ garage: [...s.garage, { ...g, id: uid() }], toast: 'Added to garage' })),
      removeGarage: (id) => set((s) => ({ garage: s.garage.filter((g) => g.id !== id) })),

      markAllRead: () => set((s) => ({ notices: s.notices.map((n) => ({ ...n, read: true })) })),
      markRead: (id) => set((s) => ({ notices: s.notices.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
      say: (msg) => set({ toast: msg }),
      resetDemo: () => set({ ...initial(), session: null }),
    }),
    {
      name: 'bikerspot-prototype-v2',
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
