import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Flag, Heart, Loader2, Lock, MessageCircle, MessagesSquare, MoreHorizontal, RefreshCw, Route as RouteIcon, Share2, Trash2, Users } from 'lucide-react'
import { Avatar, Hero, Modal, compact, fmtHours, timeAgo } from '../components/ui'
import { BrandBadge } from '../components/Scene'
import { destPhoto } from '../data/photos'
import { destById, routeById } from '../data/destinations'
import { useStore } from '../store'
import * as api from './api'
import { postTypeLabel } from './feed'
import type { useFeed } from './hooks'
import { useCommunity } from './store'
import type { Comment, Community, Post } from './types'

export function CommunityBadge({ c, size = 34 }: { c: Community; size?: number }) {
  if (c.category === 'brand' && c.brand) return <BrandBadge name={c.brand} size={size} />
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: `hsl(${c.hue} 45% 38%)` }}>
      {c.visibility === 'private' ? <Lock size={size * 0.42} /> : <Users size={size * 0.46} />}
    </span>
  )
}

const profileLink = (username: string, me: string | null) => (username === me ? '/profile' : `/u/${username}`)

export function PostCard({ post: initial, defaultOpen = false }: { post: Post; defaultOpen?: boolean }) {
  const post = useCommunity((s) => s.posts[initial.id]) ?? initial
  const liked = useCommunity((s) => !!s.liked[post.id])
  const following = useCommunity((s) => !!s.following[post.author.id])
  const me = useStore((s) => s.session)
  const myId = useStore((s) => s.userId)
  const ownsCommunity = useCommunity((s) => !!post.community && s.communities.some((x) => x.id === post.community!.id && !!myId && x.ownerId === myId))
  const c = useCommunity.getState()
  const say = useStore((s) => s.say)
  const [open, setOpen] = useState(defaultOpen)
  const [menu, setMenu] = useState(false)
  const [reported, setReported] = useState(false)
  const route = post.routeId ? routeById(post.routeId) : undefined
  const mine = post.author.id === myId

  return (
    <article className="card p-4 sm:p-5">
      <div className="flex gap-3">
        <Link to={profileLink(post.author.username, me)} aria-label={`${post.author.displayName}'s profile`}>
          <Avatar username={post.author.username} name={post.author.displayName} hue={post.author.hue} src={post.author.avatarUrl} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 text-sm">
              <Link to={profileLink(post.author.username, me)} className="font-semibold hover:underline">{mine ? 'You' : post.author.displayName}</Link>{' '}
              <span className="text-mute">@{post.author.username} · {timeAgo(post.createdAt)}</span>
              {postTypeLabel[post.type] && <span className="tag ml-2 bg-accent-soft text-accent-ink">{postTypeLabel[post.type]}</span>}
              {post.community && (
                <div className="mt-0.5 flex items-center gap-1 text-xs text-mute">
                  <Users size={12} /> in <Link to={`/community/${post.community.slug}`} className="font-medium text-accent hover:underline">{post.community.name}</Link>
                </div>
              )}
            </div>
            <div className="relative">
              <button className="rounded-full p-1.5 text-mute hover:bg-surface-2 hover:text-ink" aria-label="More actions" aria-expanded={menu} onClick={() => setMenu(!menu)}>
                <MoreHorizontal size={18} />
              </button>
              {menu && (
                <div className="absolute right-0 z-10 mt-1 w-48 overflow-hidden rounded-xl border border-line bg-surface text-sm shadow-xl" onMouseLeave={() => setMenu(false)}>
                  {(mine || ownsCommunity) && (
                    <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-bad hover:bg-surface-2" onClick={() => { setMenu(false); if (confirm('Delete this post? This can’t be undone.')) void c.remove(post.id) }}>
                      <Trash2 size={15} /> {mine ? 'Delete post' : 'Remove post'}
                    </button>
                  )}
                  {!mine && (
                    <>
                      <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface-2" onClick={() => { setMenu(false); void c.toggleFollow(post.author.id, post.author.username) }}>
                        <Users size={15} /> {following ? 'Unfollow' : 'Follow'} @{post.author.username}
                      </button>
                      <button
                        className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface-2"
                        onClick={async () => {
                          setMenu(false)
                          try {
                            await api.reportPost(post.id)
                            setReported(true)
                            say('Reported. Thanks for keeping BikerSpot safe.')
                          } catch (e) {
                            say(e instanceof Error ? e.message : 'Couldn’t send the report.')
                          }
                        }}
                      >
                        <Flag size={15} /> Report post
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {(post.content.trim() || reported) && <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{reported ? <em className="text-mute">You reported this post. It’s hidden for you.</em> : post.content}</p>}

          {post.imageUrls.some(Boolean) && !reported && <PostPhotos urls={post.imageUrls.filter(Boolean)} author={post.author.displayName} />}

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

          <div className="-ml-2 mt-3 flex items-center gap-6 text-mute">
            <ActionBtn icon={<MessageCircle size={18} />} count={post.commentCount} label="Replies" active={open} onClick={() => setOpen(!open)} />
            <ActionBtn icon={<Heart size={18} fill={liked ? 'currentColor' : 'none'} />} count={post.likeCount} label={liked ? 'Unlike' : 'Like'} active={liked} tone="text-bad" onClick={() => void c.toggleLike(post.id)} />
            <ActionBtn icon={<Share2 size={18} />} label="Share" onClick={() => { navigator.clipboard?.writeText(post.content).then(() => say('Post text copied'), () => say('Couldn’t copy')) }} />
          </div>

          {open && <Replies post={post} />}
        </div>
      </div>
    </article>
  )
}

function Replies({ post }: { post: Post }) {
  const myId = useStore((s) => s.userId)
  const say = useStore((s) => s.say)
  const bump = useCommunity((s) => s.bumpComments)
  const memberships = useCommunity((s) => s.memberships)
  const [items, setItems] = useState<Comment[] | null>(null)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const canReply = !post.community || memberships[post.community.id] === 'active'

  const load = () => {
    setError('')
    api.fetchComments(post.id).then(setItems, (e: Error) => setError(e.message))
  }
  useEffect(load, [post.id])

  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      {error && <p className="text-sm text-bad">{error} <button className="font-semibold underline" onClick={load}>Retry</button></p>}
      {items === null && !error && <p className="flex items-center gap-2 text-sm text-mute"><Loader2 size={14} className="animate-spin" /> Loading replies…</p>}
      {items?.length === 0 && <p className="text-sm text-mute">No replies yet. Start the conversation.</p>}
      {items?.map((c) => (
        <div key={c.id} className="group flex gap-2.5">
          <Avatar username={c.author.username} name={c.author.displayName} hue={c.author.hue} src={c.author.avatarUrl} size={28} />
          <div className="min-w-0 rounded-xl bg-surface-2 px-3 py-2 text-sm">
            <Link to={`/u/${c.author.username}`} className="font-semibold hover:underline">{c.author.displayName}</Link> <span className="text-xs text-mute">{timeAgo(c.createdAt)}</span>
            <div className="whitespace-pre-wrap break-words">{c.content}</div>
          </div>
          {c.author.id === myId && (
            <button
              className="self-center rounded-full p-1 text-mute opacity-60 hover:text-bad group-hover:opacity-100"
              aria-label="Delete reply"
              onClick={async () => {
                try {
                  await api.deleteComment(c.id)
                  setItems((xs) => xs?.filter((x) => x.id !== c.id) ?? null)
                  bump(post.id, -1)
                } catch (e) {
                  say(e instanceof Error ? e.message : 'Couldn’t delete the reply.')
                }
              }}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      ))}
      {canReply ? (
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!text.trim() || busy) return
            setBusy(true)
            try {
              const c = await api.addComment(post.id, text)
              setItems((xs) => [...(xs ?? []), c])
              bump(post.id, 1)
              setText('')
            } catch (err) {
              say(err instanceof Error ? err.message : 'Couldn’t post your reply.')
            } finally {
              setBusy(false)
            }
          }}
        >
          <input className="input" placeholder="Write a reply…" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} aria-label="Write a reply" />
          <button className="btn btn-primary" disabled={!text.trim() || busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : 'Reply'}</button>
        </form>
      ) : (
        <p className="text-xs text-mute">Join {post.community?.name} to reply.</p>
      )}
    </div>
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

/** Renders a useFeed result: loading, error with retry, empty state, posts and "load more". */
export function FeedList({ feed, empty }: { feed: ReturnType<typeof useFeed>; empty: React.ReactNode }) {
  if (feed.status === 'loading' && feed.posts.length === 0) {
    return <div className="card grid place-items-center px-6 py-14" role="status" aria-label="Loading posts"><Loader2 size={26} className="animate-spin text-accent" /></div>
  }
  if (feed.status === 'error' && feed.posts.length === 0) {
    return (
      <div className="card grid place-items-center gap-2 px-6 py-12 text-center">
        <div className="font-bold">Couldn’t load posts</div>
        <p className="text-sm text-mute">{feed.error}</p>
        <button className="btn btn-ghost mt-1" onClick={() => void feed.reload()}><RefreshCw size={14} /> Try again</button>
      </div>
    )
  }
  if (feed.posts.length === 0) return <>{empty}</>
  return (
    <div className="space-y-3">
      {feed.posts.map((p) => <PostCard key={p.id} post={p} />)}
      {feed.hasMore && (
        <button className="btn btn-ghost w-full" disabled={feed.loadingMore} onClick={() => void feed.loadMore()}>
          {feed.loadingMore ? <Loader2 size={15} className="animate-spin" /> : 'Load more'}
        </button>
      )}
    </div>
  )
}

export function EmptyFeed({ title, hint, action }: { title: string; hint: string; action?: React.ReactNode }) {
  return (
    <div className="card grid place-items-center gap-1 px-6 py-14 text-center">
      <MessagesSquare size={44} className="mb-2 text-ink/30" strokeWidth={1.4} />
      <div className="font-bold">{title}</div>
      <p className="max-w-sm text-sm text-mute">{hint}</p>
      {action}
    </div>
  )
}

/** 1–4 post photos in a tidy grid; tapping one opens it full size. */
function PostPhotos({ urls, author }: { urls: string[]; author: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const n = urls.length
  const grid = n === 1 ? 'grid-cols-1' : 'grid-cols-2'
  return (
    <>
      <div className={`mt-3 grid gap-1.5 overflow-hidden rounded-xl ${grid}`}>
        {urls.map((u, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`Open photo ${i + 1} of ${n}`}
            className={`relative block overflow-hidden bg-surface-2 ${n === 1 ? 'aspect-[4/3] max-h-[460px]' : 'aspect-square'} ${n === 3 && i === 0 ? 'row-span-2 !aspect-auto' : ''}`}
          >
            <img src={u} alt={`Photo ${i + 1} posted by ${author}`} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform hover:scale-[1.02]" />
          </button>
        ))}
      </div>
      {open !== null && (
        <Modal title={`Photo ${open + 1} of ${n}`} onClose={() => setOpen(null)} wide>
          <img src={urls[open]} alt={`Photo ${open + 1} posted by ${author}`} className="max-h-[70vh] w-full rounded-lg bg-surface-2 object-contain" />
          {n > 1 && (
            <div className="mt-3 flex justify-between">
              <button className="btn btn-ghost" disabled={open === 0} onClick={() => setOpen(open - 1)}>Previous</button>
              <button className="btn btn-ghost" disabled={open === n - 1} onClick={() => setOpen(open + 1)}>Next</button>
            </div>
          )}
        </Modal>
      )}
    </>
  )
}
