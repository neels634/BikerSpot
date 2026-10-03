import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bike, Bookmark, Check, ChevronRight, Clock, Flag, Gauge, GitCompareArrows, Heart, MessageCircle, MoreHorizontal, Mountain, Repeat2, Route as RouteIcon, Share2, Trash2, Users, Zap } from 'lucide-react'
import { Avatar, Hero, compact, fmtHours, timeAgo } from './ui'
import { BikeArt } from './Scene'
import { destPhoto } from '../data/photos'
import { riderByUsername } from '../data/social'
import { communities } from '../data/social'
import { destById, routeById } from '../data/destinations'
import type { Bike as BikeT, Community, Post, Route } from '../data/types'
import { useStore } from '../store'

const TYPE_LABEL: Partial<Record<Post['type'], string>> = { question: 'Question', review: 'Review', event: 'Event', ride: 'Ride' }

export const allCommunities = (custom: Community[]) => [...custom, ...communities]

export function PostCard({ post }: { post: Post }) {
  const s = useStore()
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [text, setText] = useState('')
  const [reported, setReported] = useState(false)
  const author = riderByUsername(post.author)
  const authorName = post.author === s.session || post.author === 'neelrides' ? s.profile.displayName : author?.name ?? post.author
  const community = post.communityId ? allCommunities(s.customCommunities).find((c) => c.id === post.communityId) : undefined
  const route = post.routeId ? routeById(post.routeId) : undefined
  const liked = s.liked.includes(post.id)
  const reposted = s.reposted.includes(post.id)
  const comments = s.comments[post.id] ?? []
  const mine = post.author === s.session

  return (
    <article className="card p-4 sm:p-5">
      <div className="flex gap-3">
        <Link to={post.author === 'neelrides' || post.author === s.session ? '/profile' : `/u/${post.author}`} aria-label={`${authorName}'s profile`}>
          <Avatar username={post.author} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 text-sm">
              <Link to={post.author === 'neelrides' || post.author === s.session ? '/profile' : `/u/${post.author}`} className="font-semibold hover:underline">
                {authorName}
              </Link>{' '}
              <span className="text-mute">@{post.author} · {timeAgo(post.createdAt)}</span>
              {TYPE_LABEL[post.type] && <span className="tag ml-2 bg-[#f3e8da] text-[#7a5428]">{TYPE_LABEL[post.type]}</span>}
              {community && (
                <div className="mt-0.5 flex items-center gap-1 text-xs text-mute">
                  <Users size={12} /> in{' '}
                  <Link to={`/community/${community.id}`} className="font-medium text-accent hover:underline">
                    {community.name}
                  </Link>
                </div>
              )}
            </div>
            <div className="relative">
              <button className="rounded-full p-1.5 text-mute hover:bg-surface-2 hover:text-ink" aria-label="More actions" aria-expanded={menu} onClick={() => setMenu(!menu)}>
                <MoreHorizontal size={18} />
              </button>
              {menu && (
                <div className="absolute right-0 z-10 mt-1 w-44 overflow-hidden rounded-xl border border-line bg-surface-2 text-sm shadow-xl" onMouseLeave={() => setMenu(false)}>
                  {mine && (
                    <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-bad hover:bg-surface-2" onClick={() => { s.deletePost(post.id); setMenu(false) }}>
                      <Trash2 size={15} /> Delete post
                    </button>
                  )}
                  {!mine && (
                    <>
                      <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface-2" onClick={() => { s.toggleFollow(post.author); setMenu(false) }}>
                        <Users size={15} /> {s.following.includes(post.author) ? 'Unfollow' : 'Follow'} @{post.author}
                      </button>
                      <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface-2" onClick={() => { setReported(true); s.say('Report sent to moderators'); setMenu(false) }}>
                        <Flag size={15} /> Report post
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">{reported ? <em className="text-mute">You reported this post. Moderators will review it.</em> : post.content}</p>

          {post.type === 'image' && post.hue !== undefined && !reported && (
            <Hero hue={post.hue} className="mt-3 h-52 rounded-xl border border-line" />
          )}

          {route && !reported && (
            <Link to={`/explore/${route.id}`} className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3 transition-colors hover:border-accent/50">
              <Hero hue={destById(route.to)?.hue ?? 20} photo={destPhoto(route.to)} className="grid h-14 w-14 shrink-0 place-items-center rounded-lg">
                <RouteIcon size={22} className="relative text-white" />
              </Hero>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{route.name}</div>
                <div className="text-xs text-mute">{route.km} km · ~{fmtHours(route.hours)} · {destById(route.from)?.name} → {destById(route.to)?.name}</div>
              </div>
              <ChevronRight size={18} className="text-mute" />
            </Link>
          )}

          <div className="-ml-2 mt-3 flex items-center justify-between text-mute sm:max-w-md">
            <ActionBtn icon={<MessageCircle size={18} />} count={post.commentCount} label="Comments" active={open} onClick={() => setOpen(!open)} />
            <ActionBtn icon={<Repeat2 size={18} />} count={post.reposts + (reposted ? 1 : 0)} label="Repost" active={reposted} tone="text-good" onClick={() => s.toggleRepost(post.id)} />
            <ActionBtn icon={<Heart size={18} fill={liked ? 'currentColor' : 'none'} />} count={post.likes + (liked ? 1 : 0)} label="Like" active={liked} tone="text-bad" onClick={() => s.toggleLike(post.id)} />
            <ActionBtn icon={<Share2 size={18} />} label="Share" onClick={() => { navigator.clipboard?.writeText(`${location.origin}/post/${post.id}`).catch(() => {}); s.say('Link copied') }} />
          </div>

          {open && (
            <div className="mt-3 space-y-3 border-t border-line pt-3">
              {comments.length === 0 && <p className="text-sm text-mute">No comments yet — start the conversation.</p>}
              {comments.map((c) => (
                <div key={c.id} className="flex gap-2.5">
                  <Avatar username={c.author} size={28} />
                  <div className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
                    <span className="font-semibold">{c.author === s.session ? s.profile.displayName : riderByUsername(c.author)?.name ?? c.author}</span>{' '}
                    <span className="text-xs text-mute">{timeAgo(c.createdAt)}</span>
                    <div>{c.content}</div>
                  </div>
                </div>
              ))}
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!text.trim()) return
                  s.addComment(post.id, text.trim())
                  setText('')
                }}
              >
                <input className="input" placeholder="Write a reply…" value={text} onChange={(e) => setText(e.target.value)} aria-label="Write a reply" />
                <button className="btn btn-primary" disabled={!text.trim()}>Reply</button>
              </form>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

function ActionBtn({ icon, count, label, active, tone = 'text-accent', onClick }: { icon: React.ReactNode; count?: number; label: string; active?: boolean; tone?: string; onClick: () => void }) {
  return (
    <button aria-label={label} aria-pressed={active} onClick={onClick} className={`group flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm transition-colors hover:bg-surface-2 ${active ? tone : 'hover:text-ink'}`}>
      {icon}
      {count !== undefined && <span className="tabular-nums">{compact(count)}</span>}
    </button>
  )
}

export function RouteCard({ route, compactCard }: { route: Route; compactCard?: boolean }) {
  const saved = useStore((s) => s.savedRoutes.includes(route.id))
  const toggle = useStore((s) => s.toggleSavedRoute)
  const nav = useNavigate()
  const to = destById(route.to)!
  const from = destById(route.from)!
  return (
    <div className="card group relative overflow-hidden transition-colors hover:border-accent/50">
      <button onClick={() => nav(`/explore/${route.id}`)} className="block w-full text-left">
        <Hero hue={to.hue} photo={destPhoto(to.id)} className={compactCard ? 'h-32' : 'h-40'}>
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            <span className="tag bg-black/40 text-white backdrop-blur">{route.categories[0]}</span>
            <span className="tag bg-black/40 text-white backdrop-blur">{to.category}</span>
          </div>
          <div className="absolute bottom-3 left-3 right-3 text-white">
            <div className="font-display text-2xl font-bold leading-tight">{route.name}</div>
          </div>
        </Hero>
        <div className="p-3.5">
          <div className="text-xs text-mute">{from.name} → {to.name}</div>
          <div className="mt-2 flex items-center gap-3 whitespace-nowrap text-sm">
            <span className="flex items-center gap-1.5"><RouteIcon size={14} className="text-accent" /> {route.km} km</span>
            <span className="flex items-center gap-1.5 text-mute"><Clock size={14} /> ~{fmtHours(route.hours)}</span>
            <span className="flex items-center gap-1.5 text-mute"><Mountain size={14} /> {route.difficulty}</span>
          </div>
          {!compactCard && <p className="mt-2 line-clamp-2 text-xs text-mute">{route.description}</p>}
        </div>
      </button>
      <button
        onClick={() => toggle(route.id)}
        aria-pressed={saved}
        aria-label={saved ? 'Unsave route' : 'Save route'}
        className={`absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full backdrop-blur transition-colors ${saved ? 'bg-accent text-white' : 'bg-black/50 text-white hover:bg-black/70'}`}
      >
        <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}

export function BikeCard({ bike, selected, onSelect }: { bike: BikeT; selected?: boolean; onSelect?: (id: string) => void }) {
  const s = useStore()
  const fav = s.favBikes.includes(bike.id)
  const cmp = s.compare.includes(bike.id)
  const inner = (
    <>
      <BikeArt hue={bike.hue} bikeId={bike.id} className="h-32" />
      <div className="p-3">
        <div className="truncate text-[15px] font-bold leading-tight">{bike.brand} {bike.model}</div>
        <div className="mt-1 text-[17px] font-extrabold leading-none">{bike.priceLakh ? `₹ ${bike.priceLakh.toFixed(2)} Lakh` : 'Price n/a'}</div>
        <div className="text-[10px] text-mute">(Ex-showroom, approx.)</div>
        <div className="mt-2 flex items-center gap-2.5 whitespace-nowrap text-[10.5px] text-mute">
          <span className="flex items-center gap-1"><Gauge size={12} /> {bike.cc ? `${bike.cc} cc` : 'Electric'}</span>
          <span className="flex items-center gap-1"><Zap size={12} /> {bike.bhp ? `${bike.bhp} hp` : '—'}</span>
          <span className="flex items-center gap-1"><Bike size={12} /> {bike.category}</span>
        </div>
      </div>
    </>
  )
  return (
    <div className={`card relative overflow-hidden transition-shadow hover:shadow-md ${selected ? 'ring-2 ring-accent' : ''}`}>
      {onSelect ? <button className="block w-full text-left" onClick={() => onSelect(bike.id)} aria-label={`Preview ${bike.brand} ${bike.model}`}>{inner}</button> : <Link to={`/bikes/${bike.id}`} className="block">{inner}</Link>}
      <button
        className={`absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white/90 shadow ${fav ? 'text-bad' : 'text-ink/70'}`}
        onClick={() => s.toggleFavBike(bike.id)} aria-pressed={fav} aria-label={fav ? 'Remove from wishlist' : 'Add to wishlist'}
      >
        <Heart size={14} fill={fav ? 'currentColor' : 'none'} />
      </button>
      <button
        className={`absolute left-2 top-2 flex h-7 items-center gap-1 rounded-full px-2 text-[10px] font-semibold shadow ${cmp ? 'bg-accent text-white' : 'bg-white/90 text-ink/70'}`}
        onClick={() => s.toggleCompare(bike.id)} aria-pressed={cmp}
      >
        {cmp ? <Check size={12} /> : <GitCompareArrows size={12} />} Compare
      </button>
    </div>
  )
}

export type FeedTab = 'all' | 'rides' | 'questions' | 'reviews' | 'events' | 'media'
export const feedTabs: { id: FeedTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'rides', label: 'Rides' },
  { id: 'questions', label: 'Questions' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'events', label: 'Events' },
]
export const matchFeedTab = (tab: FeedTab, p: Post) =>
  tab === 'all' ||
  (tab === 'rides' && (p.type === 'ride' || p.type === 'route')) ||
  (tab === 'questions' && p.type === 'question') ||
  (tab === 'reviews' && p.type === 'review') ||
  (tab === 'events' && p.type === 'event') ||
  (tab === 'media' && p.type === 'image')
