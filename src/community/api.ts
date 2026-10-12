// Every community call to the backend. Functions throw an Error with a rider-friendly message on failure.
// Row level security (supabase/migrations) decides what each rider can see and change; nothing here is trusted.
import { friendlyError, supabase } from '../backend/supabase'
import { useStore } from '../store'
import { signPhotos } from '../media/upload'
import { COMMUNITY_SELECT, POST_SELECT, searchTerm, tabTypes, toAuthor, toComment, toCommunity, toPost, toProfile } from './feed'
import type { Comment, Community, FeedTab, Member, Membership, Post, PostType, RiderProfile, Visibility } from './types'

export const PAGE = 20

type Res<T> = { data: T; error: { message?: string; code?: string } | null }

function check<T>(res: Res<T>, fallback?: string): NonNullable<T> {
  if (res.error) throw new Error(friendlyError(res.error, fallback))
  if (res.data == null) throw new Error(fallback ?? 'Something went wrong. Try again.')
  return res.data
}

/** For single-row lookups where "not found" is a normal answer. */
function checkMaybe<T>(res: Res<T>, fallback?: string): T | null {
  if (res.error) throw new Error(friendlyError(res.error, fallback))
  return res.data ?? null
}

const me = () => {
  const id = useStore.getState().userId
  if (!id) throw new Error('You’re signed out. Sign in again.')
  return id
}

/* ---------------- posts ---------------- */

/** Adds signed links for post photos (one Storage request per page). Storage only signs photos of posts the rider
 *  can see; a post whose links fail still shows its text. */
async function withPhotoLinks(posts: Post[]): Promise<Post[]> {
  const urls = await signPhotos('post-images', posts.flatMap((p) => p.images))
  return posts.map((p) => (p.images.length ? { ...p, imageUrls: p.images.map((x) => urls.get(x) ?? '') } : p))
}

export async function fetchPosts(opts: { communityId?: string; authorId?: string; tab?: FeedTab; before?: string; search?: string; limit?: number } = {}): Promise<Post[]> {
  let q = supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(opts.limit ?? PAGE)
  if (opts.communityId) q = q.eq('community_id', opts.communityId)
  if (opts.authorId) q = q.eq('author_id', opts.authorId)
  const types = opts.tab ? tabTypes(opts.tab) : null
  if (types) q = q.in('type', types)
  if (opts.before) q = q.lt('created_at', opts.before)
  if (opts.search !== undefined) {
    const t = searchTerm(opts.search)
    if (!t) return []
    q = q.ilike('content', `%${t}%`)
  }
  return withPhotoLinks(check(await q, 'Couldn’t load posts.').map((r) => toPost(r as Record<string, unknown>)))
}

export async function fetchPost(id: string): Promise<Post | null> {
  const row = checkMaybe(await supabase.from('posts').select(POST_SELECT).eq('id', id).maybeSingle(), 'Couldn’t load this post.')
  return row ? (await withPhotoLinks([toPost(row as Record<string, unknown>)]))[0] : null
}

/** Which of these posts the signed-in rider has liked. */
export async function fetchLiked(postIds: string[]): Promise<string[]> {
  if (!postIds.length) return []
  const rows = check(await supabase.from('post_likes').select('post_id').eq('user_id', me()).in('post_id', postIds))
  return rows.map((r) => r.post_id as string)
}

export async function createPost(input: { content: string; type: PostType; communityId?: string | null; routeId?: string | null; images?: string[] }): Promise<Post> {
  const row = check(
    await supabase
      .from('posts')
      .insert({ content: input.content.trim(), type: input.type, community_id: input.communityId || null, route_id: input.routeId || null, images: input.images ?? [] })
      .select(POST_SELECT)
      .single(),
    'Couldn’t publish your post. Try again.',
  )
  return (await withPhotoLinks([toPost(row as Record<string, unknown>)]))[0]
}

export async function deletePost(id: string) {
  const rows = check(await supabase.from('posts').delete().eq('id', id).select('id'), 'Couldn’t delete the post.')
  if (!rows.length) throw new Error('You can only delete your own posts.')
}

export async function setLike(postId: string, liked: boolean) {
  if (liked) {
    const res = await supabase.from('post_likes').insert({ post_id: postId })
    if (res.error && res.error.code !== '23505') check(res) // already liked is fine
  } else {
    check(await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', me()))
  }
}

export async function reportPost(postId: string, reason = '') {
  const res = await supabase.from('post_reports').insert({ post_id: postId, reason })
  if (res.error && res.error.code !== '23505') check(res, 'Couldn’t send the report.')
}

/* ---------------- comments ---------------- */

const COMMENT_SELECT = 'id, post_id, content, created_at, author:profiles!comments_author_id_fkey(id, username, display_name, hue, avatar_url)'

export async function fetchComments(postId: string): Promise<Comment[]> {
  const rows = check(await supabase.from('comments').select(COMMENT_SELECT).eq('post_id', postId).order('created_at').limit(200), 'Couldn’t load replies.')
  return rows.map((r) => toComment(r as Record<string, unknown>))
}

export async function addComment(postId: string, content: string): Promise<Comment> {
  const row = check(await supabase.from('comments').insert({ post_id: postId, content: content.trim() }).select(COMMENT_SELECT).single(), 'Couldn’t post your reply.')
  return toComment(row as Record<string, unknown>)
}

export async function deleteComment(id: string) {
  check(await supabase.from('comments').delete().eq('id', id), 'Couldn’t delete the reply.')
}

/* ---------------- communities ---------------- */

export async function fetchCommunities(): Promise<Community[]> {
  const rows = check(await supabase.from('communities').select(COMMUNITY_SELECT).order('member_count', { ascending: false }).limit(500), 'Couldn’t load communities.')
  return rows.map((r) => toCommunity(r as Record<string, unknown>))
}

export async function fetchCommunity(id: string): Promise<Community | null> {
  const row = checkMaybe(await supabase.from('communities').select(COMMUNITY_SELECT).eq('id', id).maybeSingle())
  return row ? toCommunity(row as Record<string, unknown>) : null
}

export async function createCommunity(input: { name: string; description: string; visibility: Visibility; rules: string[] }): Promise<Community> {
  const row = check(
    await supabase.from('communities').insert({ name: input.name.trim(), description: input.description.trim(), visibility: input.visibility, rules: input.rules }).select('id').single(),
    'Couldn’t create the community. Try again.',
  )
  // Re-read so the member count includes the owner (it is set by a trigger after the insert).
  const created = await fetchCommunity(row.id as string)
  if (!created) throw new Error('Couldn’t load the new community.')
  return created
}

export async function fetchMemberships(): Promise<Record<string, Membership>> {
  const rows = check(await supabase.from('community_members').select('community_id, status').eq('user_id', me()))
  return Object.fromEntries(rows.map((r) => [r.community_id as string, r.status as Membership]))
}

/** Joins a public community, or requests to join a private one. Returns the resulting status. */
export async function joinCommunity(communityId: string): Promise<Membership> {
  const res = await supabase.from('community_members').insert({ community_id: communityId }).select('status').single()
  if (res.error?.code === '23505') return (await fetchMemberships())[communityId] ?? 'pending'
  return check(res, 'Couldn’t join. Try again.').status as Membership
}

export async function leaveCommunity(communityId: string) {
  const rows = check(await supabase.from('community_members').delete().eq('community_id', communityId).eq('user_id', me()).select('user_id'), 'Couldn’t leave. Try again.')
  if (!rows.length) throw new Error('Owners can’t leave their own community.')
}

export async function fetchMembers(communityId: string): Promise<Member[]> {
  const rows = check(
    await supabase
      .from('community_members')
      .select('role, status, rider:profiles!community_members_user_id_fkey(id, username, display_name, hue, avatar_url)')
      .eq('community_id', communityId)
      .order('created_at')
      .limit(100),
    'Couldn’t load members.',
  )
  return rows.map((r) => ({ rider: toAuthor((Array.isArray(r.rider) ? r.rider[0] : r.rider) as Record<string, unknown>), role: r.role as Member['role'], status: r.status as Membership }))
}

export async function approveMember(communityId: string, userId: string) {
  const rows = check(await supabase.from('community_members').update({ status: 'active' }).eq('community_id', communityId).eq('user_id', userId).select('user_id'), 'Couldn’t approve the request.')
  if (!rows.length) throw new Error('Only the community owner can approve requests.')
}

export async function removeMember(communityId: string, userId: string) {
  check(await supabase.from('community_members').delete().eq('community_id', communityId).eq('user_id', userId), 'Couldn’t remove the member.')
}

/* ---------------- riders ---------------- */

const PROFILE_SELECT = 'id, username, display_name, hue, avatar_url, bio, location, created_at, about, riding_since, riding_style, interests, bike'

export async function fetchProfile(username: string): Promise<RiderProfile | null> {
  const row = checkMaybe(await supabase.from('profiles').select(PROFILE_SELECT).eq('username', username.toLowerCase()).maybeSingle(), 'Couldn’t load this rider.')
  return row ? toProfile(row as Record<string, unknown>) : null
}

export async function searchRiders(query: string): Promise<RiderProfile[]> {
  const t = searchTerm(query)
  if (!t) return []
  const rows = check(await supabase.from('profiles').select(PROFILE_SELECT).or(`username.ilike.%${t}%,display_name.ilike.%${t}%`).limit(10), 'Couldn’t search riders.')
  return rows.map((r) => toProfile(r as Record<string, unknown>))
}

export async function fetchFollowing(): Promise<string[]> {
  const rows = check(await supabase.from('follows').select('followee_id').eq('follower_id', me()))
  return rows.map((r) => r.followee_id as string)
}

export async function setFollow(userId: string, follow: boolean) {
  if (follow) {
    const res = await supabase.from('follows').insert({ followee_id: userId })
    if (res.error && res.error.code !== '23505') check(res, 'Couldn’t follow. Try again.')
  } else {
    check(await supabase.from('follows').delete().eq('follower_id', me()).eq('followee_id', userId), 'Couldn’t unfollow. Try again.')
  }
}

const count = async (q: PromiseLike<{ count: number | null; error: { message?: string } | null }>) => {
  const r = await q
  if (r.error) throw new Error(friendlyError(r.error))
  return r.count ?? 0
}

export async function fetchRiderStats(userId: string) {
  const [posts, followers, following] = await Promise.all([
    count(supabase.from('posts').select('id', { count: 'exact', head: true }).eq('author_id', userId)),
    count(supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('followee_id', userId)),
    count(supabase.from('follows').select('followee_id', { count: 'exact', head: true }).eq('follower_id', userId)),
  ])
  return { posts, followers, following }
}

export async function fetchRiderCount() {
  return count(supabase.from('profiles').select('id', { count: 'exact', head: true }))
}

