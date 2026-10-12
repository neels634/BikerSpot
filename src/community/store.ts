// Client-side cache of community data for the signed-in rider. Not persisted: the backend is the source of truth.
// Posts are cached by id so a like or new reply shows up on every feed that lists the post.
import { removePhotos } from '../media/upload'
import { create } from 'zustand'
import { useStore } from '../store'
import * as api from './api'
import { withLike } from './feed'
import type { Community, Membership, Post, PostType, Visibility } from './types'

interface CommunityState {
  communities: Community[]
  communitiesStatus: 'idle' | 'loading' | 'ready' | 'error'
  memberships: Record<string, Membership>
  following: Record<string, true>
  posts: Record<string, Post>
  liked: Record<string, true>
  /** Bumped when posts are created or deleted so open feeds reload. */
  feedVersion: number

  loadCommunities: (force?: boolean) => Promise<void>
  loadMine: () => Promise<void>
  reset: () => void
  remember: (posts: Post[]) => Promise<void>
  publish: (input: { content: string; type: PostType; communityId?: string | null; routeId?: string | null; images?: string[] }) => Promise<Post>
  remove: (postId: string) => Promise<void>
  toggleLike: (postId: string) => Promise<void>
  bumpComments: (postId: string, by: number) => void
  join: (c: Community) => Promise<void>
  leave: (c: Community) => Promise<void>
  create: (input: { name: string; description: string; visibility: Visibility; rules: string[] }) => Promise<Community>
  toggleFollow: (userId: string, username: string) => Promise<void>
}

const say = (msg: string) => useStore.getState().say(msg)
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

const empty = () => ({
  communities: [] as Community[],
  communitiesStatus: 'idle' as const,
  memberships: {} as Record<string, Membership>,
  following: {} as Record<string, true>,
  posts: {} as Record<string, Post>,
  liked: {} as Record<string, true>,
  feedVersion: 0,
})

export const useCommunity = create<CommunityState>()((set, get) => ({
  ...empty(),

  loadCommunities: async (force) => {
    const st = get().communitiesStatus
    if (!force && (st === 'loading' || st === 'ready')) return
    set({ communitiesStatus: 'loading' })
    try {
      set({ communities: await api.fetchCommunities(), communitiesStatus: 'ready' })
    } catch {
      set({ communitiesStatus: 'error' })
    }
  },

  loadMine: async () => {
    try {
      const [memberships, following] = await Promise.all([api.fetchMemberships(), api.fetchFollowing()])
      set({ memberships, following: Object.fromEntries(following.map((id) => [id, true as const])) })
    } catch {
      /* feeds still work; membership buttons fall back to "Join" until the next load */
    }
  },

  reset: () => set(empty()),

  remember: async (posts) => {
    set((s) => ({ posts: { ...s.posts, ...Object.fromEntries(posts.map((p) => [p.id, p])) } }))
    try {
      const liked = await api.fetchLiked(posts.map((p) => p.id))
      set((s) => {
        const next = { ...s.liked }
        for (const p of posts) delete next[p.id]
        for (const id of liked) next[id] = true
        return { liked: next }
      })
    } catch {
      /* like state is cosmetic until the rider taps the button */
    }
  },

  publish: async (input) => {
    const post = await api.createPost(input)
    set((s) => ({ posts: { ...s.posts, [post.id]: post }, feedVersion: s.feedVersion + 1 }))
    say('Posted')
    return post
  },

  remove: async (postId) => {
    try {
      const images = get().posts[postId]?.images ?? []
      await api.deletePost(postId)
      // Only the author can delete their files (Storage rules); for a community owner removing a post this is a no-op.
      void removePhotos('post-images', images)
      set((s) => {
        const posts = { ...s.posts }
        delete posts[postId]
        return { posts, feedVersion: s.feedVersion + 1 }
      })
      say('Post deleted')
    } catch (e) {
      say(errMsg(e))
    }
  },

  toggleLike: async (postId) => {
    const post = get().posts[postId]
    if (!post) return
    const liking = !get().liked[postId]
    const apply = (on: boolean) =>
      set((s) => {
        const liked = { ...s.liked }
        if (on) liked[postId] = true
        else delete liked[postId]
        const p = s.posts[postId]
        return { liked, posts: p ? { ...s.posts, [postId]: withLike(p, on) } : s.posts }
      })
    apply(liking)
    try {
      await api.setLike(postId, liking)
    } catch (e) {
      apply(!liking)
      say(errMsg(e))
    }
  },

  bumpComments: (postId, by) =>
    set((s) => {
      const p = s.posts[postId]
      return p ? { posts: { ...s.posts, [postId]: { ...p, commentCount: Math.max(0, p.commentCount + by) } } } : {}
    }),

  join: async (c) => {
    try {
      const status = await api.joinCommunity(c.id)
      set((s) => ({
        memberships: { ...s.memberships, [c.id]: status },
        communities: s.communities.map((x) => (x.id === c.id && status === 'active' ? { ...x, memberCount: x.memberCount + 1 } : x)),
      }))
      say(status === 'active' ? `Joined ${c.name}` : 'Request sent to the community owner')
    } catch (e) {
      say(errMsg(e))
    }
  },

  leave: async (c) => {
    const was = get().memberships[c.id]
    try {
      await api.leaveCommunity(c.id)
      set((s) => {
        const memberships = { ...s.memberships }
        delete memberships[c.id]
        return {
          memberships,
          communities: s.communities.map((x) => (x.id === c.id && was === 'active' ? { ...x, memberCount: Math.max(0, x.memberCount - 1) } : x)),
          feedVersion: s.feedVersion + 1,
        }
      })
      say(was === 'pending' ? 'Request cancelled' : `Left ${c.name}`)
    } catch (e) {
      say(errMsg(e))
    }
  },

  create: async (input) => {
    const c = await api.createCommunity(input)
    set((s) => ({ communities: [c, ...s.communities], memberships: { ...s.memberships, [c.id]: 'active' } }))
    say(`${c.name} created`)
    return c
  },

  toggleFollow: async (userId, username) => {
    const on = !!get().following[userId]
    const apply = (follow: boolean) =>
      set((s) => {
        const following = { ...s.following }
        if (follow) following[userId] = true
        else delete following[userId]
        return { following }
      })
    apply(!on)
    try {
      await api.setFollow(userId, !on)
      say(on ? `Unfollowed @${username}` : `Following @${username}`)
    } catch (e) {
      apply(on)
      say(errMsg(e))
    }
  },
}))

/** Loads the rider's memberships and follows whenever someone signs in, and clears the cache on sign-out. */
let lastUser: string | null = null
useStore.subscribe((s) => {
  if (s.userId === lastUser) return
  lastUser = s.userId
  useCommunity.getState().reset()
  if (s.userId) {
    void useCommunity.getState().loadMine()
    void useCommunity.getState().loadCommunities(true)
  }
})
