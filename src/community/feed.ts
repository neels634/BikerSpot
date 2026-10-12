// Pure helpers for the community: row mapping, feed tabs, sidebar grouping, search terms. No I/O here.
import { POST_PHOTO_LIMIT, toPhotoPaths } from '../media/paths.ts'
import type { Author, Comment, Community, Membership, Post, PostType, RiderProfile, FeedTab } from './types.ts'

export const feedTabs: { id: FeedTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'rides', label: 'Rides' },
  { id: 'questions', label: 'Questions' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'events', label: 'Events' },
]

/** Post types shown on a feed tab; null means every type. */
export function tabTypes(tab: FeedTab): PostType[] | null {
  switch (tab) {
    case 'rides': return ['ride', 'route']
    case 'questions': return ['question']
    case 'reviews': return ['review']
    case 'events': return ['event']
    default: return null
  }
}

export const postTypeLabel: Partial<Record<PostType, string>> = { question: 'Question', review: 'Review', event: 'Event', ride: 'Ride' }

/** The columns every post query selects, with its author and community embedded. */
export const POST_SELECT =
  'id, type, content, route_id, images, like_count, comment_count, created_at, author:profiles!posts_author_id_fkey(id, username, display_name, hue, avatar_url), community:communities(id, slug, name)'
export const COMMUNITY_SELECT = 'id, slug, name, description, category, brand, visibility, rules, hue, owner_id, member_count'

type Row = Record<string, unknown>
const one = (v: unknown): Row | null => (Array.isArray(v) ? (v[0] as Row) ?? null : (v as Row) ?? null)

export function toAuthor(r: Row | null): Author {
  if (!r) return { id: '', username: 'unknown', displayName: 'Former rider', hue: 0, avatarUrl: null }
  return { id: String(r.id), username: String(r.username), displayName: String(r.display_name ?? r.username), hue: Number(r.hue ?? 0), avatarUrl: typeof r.avatar_url === 'string' ? r.avatar_url : null }
}

export function toProfile(r: Row): RiderProfile {
  return {
    ...toAuthor(r), bio: String(r.bio ?? ''), location: String(r.location ?? ''), createdAt: String(r.created_at ?? ''),
    about: String(r.about ?? ''), ridingSince: typeof r.riding_since === 'number' ? r.riding_since : null, ridingStyle: String(r.riding_style ?? ''),
    interests: Array.isArray(r.interests) ? r.interests.map(String) : [], bike: String(r.bike ?? ''),
  }
}

export function toPost(r: Row): Post {
  const c = one(r.community)
  return {
    id: String(r.id),
    author: toAuthor(one(r.author)),
    community: c ? { id: String(c.id), slug: String(c.slug), name: String(c.name) } : null,
    type: r.type as PostType,
    content: String(r.content),
    routeId: (r.route_id as string | null) ?? null,
    images: toPhotoPaths(r.images),
    imageUrls: [],
    likeCount: Number(r.like_count ?? 0),
    commentCount: Number(r.comment_count ?? 0),
    createdAt: String(r.created_at),
  }
}

export function toComment(r: Row): Comment {
  return { id: String(r.id), postId: String(r.post_id), author: toAuthor(one(r.author)), content: String(r.content), createdAt: String(r.created_at) }
}

export function toCommunity(r: Row): Community {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    description: String(r.description ?? ''),
    category: r.category as Community['category'],
    brand: (r.brand as string | null) ?? null,
    visibility: r.visibility as Community['visibility'],
    rules: (r.rules as string[] | null) ?? [],
    hue: Number(r.hue ?? 0),
    ownerId: (r.owner_id as string | null) ?? null,
    memberCount: Number(r.member_count ?? 0),
  }
}

/** Optimistic like toggle: flips the count by one, never below zero. */
export function withLike(post: Post, liked: boolean): Post {
  return { ...post, likeCount: Math.max(0, post.likeCount + (liked ? 1 : -1)) }
}

/**
 * Sidebar sections. Private groups only show to their members (active or pending) and owner;
 * everyone else can still open one by link and request to join.
 */
export function groupCommunities(list: Community[], memberships: Record<string, Membership>, userId: string | null, query = '') {
  const q = query.trim().toLowerCase()
  const visible = list.filter(
    (c) =>
      (c.visibility === 'public' || memberships[c.id] || (userId && c.ownerId === userId)) &&
      (!q || `${c.name} ${c.brand ?? ''} ${c.description}`.toLowerCase().includes(q)),
  )
  const byMembers = (a: Community, b: Community) => b.memberCount - a.memberCount || a.name.localeCompare(b.name)
  return {
    visible,
    sections: [
      { title: 'Your Communities', items: visible.filter((c) => memberships[c.id] === 'active').sort(byMembers) },
      { title: 'Brand Communities', items: visible.filter((c) => c.category === 'brand' && memberships[c.id] !== 'active').sort(byMembers) },
      { title: 'Models & Interests', items: visible.filter((c) => (c.category === 'model' || c.category === 'interest') && memberships[c.id] !== 'active').sort(byMembers) },
      { title: 'Riding Groups', items: visible.filter((c) => c.category === 'group' && memberships[c.id] !== 'active').sort(byMembers) },
    ].filter((s) => s.items.length > 0),
  }
}

/**
 * Makes user text safe inside a PostgREST `ilike` pattern and `or=(...)` filter: drops the characters
 * that delimit filters and escapes the LIKE wildcards. Returns '' when nothing searchable is left.
 */
export function searchTerm(q: string) {
  return q.replace(/[,()"\\:*]/g, ' ').replace(/[%_]/g, (m) => `\\${m}`).replace(/\s+/g, ' ').trim().slice(0, 40)
}

export function validatePost(content: string, photoCount = 0) {
  const t = content.trim()
  if (!t && photoCount === 0) return 'Write something or add a photo first.'
  if (photoCount > POST_PHOTO_LIMIT) return `Add at most ${POST_PHOTO_LIMIT} photos.`
  if (t.length > 500) return 'Posts can be at most 500 characters.'
  return null
}

export function validateCommunity(input: { name: string; description: string; rules: string[] }) {
  const name = input.name.trim()
  if (name.length < 3) return 'Give your community a name (3+ characters).'
  if (name.length > 50) return 'Community names can be at most 50 characters.'
  if (input.description.length > 240) return 'Descriptions can be at most 240 characters.'
  if (input.rules.length > 10) return 'Add at most 10 rules.'
  return null
}
