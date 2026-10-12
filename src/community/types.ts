// Community domain types, as the app uses them. Rows come from the Supabase tables in supabase/migrations.

export interface Author {
  id: string
  username: string
  displayName: string
  hue: number
  /** Small JPEG data URL, or null for the coloured initial. */
  avatarUrl: string | null
}

export interface RiderProfile extends Author {
  bio: string
  location: string
  createdAt: string
  about: string
  ridingSince: number | null
  ridingStyle: string
  interests: string[]
  bike: string
}

export type CommunityCategory = 'brand' | 'model' | 'interest' | 'group'
export type Visibility = 'public' | 'private'

export interface Community {
  id: string
  slug: string
  name: string
  description: string
  category: CommunityCategory
  brand: string | null
  visibility: Visibility
  rules: string[]
  hue: number
  ownerId: string | null
  memberCount: number
}

export type Membership = 'active' | 'pending'

export interface Member {
  rider: Author
  role: 'owner' | 'member'
  status: Membership
}

export type PostType = 'text' | 'route' | 'ride' | 'question' | 'review' | 'event'

export interface Post {
  id: string
  author: Author
  community: { id: string; slug: string; name: string } | null
  type: PostType
  content: string
  routeId: string | null
  /** Storage paths in the private post-images bucket (0–4), shown in order. */
  images: string[]
  /** Signed links for `images`, same order ('' where a link couldn't be made). Filled by api.ts, not stored. */
  imageUrls: string[]
  likeCount: number
  commentCount: number
  /** ISO timestamp; also the pagination cursor. */
  createdAt: string
}

export interface Comment {
  id: string
  postId: string
  author: Author
  content: string
  createdAt: string
}

export type FeedTab = 'all' | 'rides' | 'questions' | 'reviews' | 'events'
