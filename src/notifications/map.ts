// Notifications: row mapping and how each kind reads and where it links. Pure: no I/O, no React.
// Rows are written only by database triggers (supabase/migrations/*_notifications.sql).
import type { Author } from '../community/types.ts'

export type NotificationType =
  | 'like' | 'comment' | 'follow' | 'join_request' | 'join_approved'
  | 'booking' | 'booking_cancelled' | 'tour_cancelled' | 'organizer_verified'

export interface AppNotification {
  id: string
  type: NotificationType
  actor: Author | null
  post: { id: string; content: string } | null
  community: { slug: string; name: string } | null
  tour: { id: string; title: string } | null
  bookingRef: string | null
  createdAt: string
  read: boolean
}

export const NOTIFICATION_SELECT =
  'id, type, created_at, read_at, booking_ref, actor:profiles!notifications_actor_id_fkey(id, username, display_name, hue, avatar_url), post:posts(id, content), community:communities(slug, name), tour:tours(id, title)'

type Row = Record<string, unknown>
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))

export function toNotification(r: Row): AppNotification {
  const a = one(r.actor), p = one(r.post), c = one(r.community), t = one(r.tour)
  return {
    id: String(r.id),
    type: String(r.type) as NotificationType,
    actor: a ? { id: String(a.id), username: String(a.username), displayName: String(a.display_name ?? a.username), hue: Number(a.hue ?? 0), avatarUrl: typeof a.avatar_url === 'string' ? a.avatar_url : null } : null,
    post: p ? { id: String(p.id), content: String(p.content ?? '') } : null,
    community: c ? { slug: String(c.slug), name: String(c.name) } : null,
    tour: t ? { id: String(t.id), title: String(t.title) } : null,
    bookingRef: (r.booking_ref as string) ?? null,
    createdAt: String(r.created_at),
    read: r.read_at != null,
  }
}

const snippet = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/** What the notification says and where tapping it goes. */
export function describe(n: AppNotification): { text: string; link: string } {
  const who = n.actor?.displayName ?? 'A rider'
  const post = n.post ? `: “${snippet(n.post.content)}”` : ''
  const tour = n.tour?.title ?? 'your ride'
  switch (n.type) {
    case 'like': return { text: `${who} liked your post${post}`, link: n.post ? `/post/${n.post.id}` : '/community' }
    case 'comment': return { text: `${who} replied to your post${post}`, link: n.post ? `/post/${n.post.id}` : '/community' }
    case 'follow': return { text: `${who} started following you`, link: n.actor ? `/u/${n.actor.username}` : '/community' }
    case 'join_request': return { text: `${who} asked to join ${n.community?.name ?? 'your community'}`, link: n.community ? `/community/${n.community.slug}` : '/community' }
    case 'join_approved': return { text: `You’re now a member of ${n.community?.name ?? 'a private community'}`, link: n.community ? `/community/${n.community.slug}` : '/community' }
    case 'booking': return { text: `${who} booked ${tour}${n.bookingRef ? ` (${n.bookingRef})` : ''}`, link: '/book-rides/organizer' }
    case 'booking_cancelled': return { text: `${who} cancelled their booking on ${tour}${n.bookingRef ? ` (${n.bookingRef})` : ''}`, link: '/book-rides/organizer' }
    case 'tour_cancelled': return { text: `The organizer cancelled ${tour}. Your booking${n.bookingRef ? ` ${n.bookingRef}` : ''} gets a full refund (mock payment).`, link: n.bookingRef ? `/book-rides/bookings/${n.bookingRef}` : '/book-rides/bookings' }
    case 'organizer_verified': return { text: 'Your organizer profile is now verified. Riders will see the Verified badge on your rides.', link: '/book-rides/organizer' }
    default: return { text: 'New activity', link: '/' }
  }
}
