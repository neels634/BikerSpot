import { useState } from 'react'
import { Loader2, Route as RouteIcon, Tag, X } from 'lucide-react'
import { Avatar } from './ui'
import { useStore } from '../store'
import { routes } from '../data/destinations'
import { useCommunity } from '../community/store'
import { validatePost } from '../community/feed'
import type { PostType } from '../community/types'

const kinds: { id: PostType; label: string }[] = [
  { id: 'text', label: 'Discussion' },
  { id: 'ride', label: 'Ride' },
  { id: 'question', label: 'Question' },
  { id: 'review', label: 'Review' },
  { id: 'event', label: 'Event' },
]

export function Composer({ onDone, defaultCommunity }: { onDone?: () => void; defaultCommunity?: string }) {
  const session = useStore((s) => s.session)
  const communities = useCommunity((s) => s.communities)
  const memberships = useCommunity((s) => s.memberships)
  const publish = useCommunity((s) => s.publish)
  const [text, setText] = useState('')
  const [community, setCommunity] = useState(defaultCommunity ?? '')
  const [routeId, setRouteId] = useState('')
  const [showRoute, setShowRoute] = useState(false)
  const [kind, setKind] = useState<PostType>('text')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const joined = communities.filter((c) => memberships[c.id] === 'active')
  const max = 500

  return (
    <form
      className={onDone ? '' : 'card p-3.5'}
      onSubmit={async (e) => {
        e.preventDefault()
        const invalid = validatePost(text)
        if (invalid) return setErr(invalid)
        setBusy(true)
        setErr('')
        try {
          await publish({ content: text, communityId: community || null, routeId: routeId || null, type: kind === 'text' && routeId ? 'route' : kind })
          setText('')
          setRouteId('')
          setShowRoute(false)
          setKind('text')
          onDone?.()
        } catch (e2) {
          setErr(e2 instanceof Error ? e2.message : 'Couldn’t publish your post. Try again.')
        } finally {
          setBusy(false)
        }
      }}
    >
      <div>
        <div className="flex items-start gap-3">
          {session && <Avatar username={session} size={38} />}
          <div className="min-w-0 flex-1">
            <textarea
              className="w-full resize-none rounded-lg bg-surface-2 px-3.5 py-2.5 text-[15px] placeholder:text-mute focus:outline-2 focus:outline-accent"
              rows={onDone ? 4 : 2}
              maxLength={max}
              placeholder="What's on your mind, rider?"
              aria-label="Post content"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        </div>
        {showRoute && (
          <div className="mt-2 flex items-center gap-2">
            <select className="input" value={routeId} onChange={(e) => setRouteId(e.target.value)} aria-label="Link a route">
              <option value="">Select a route…</option>
              {routes.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.km} km</option>)}
            </select>
            <button type="button" className="rounded-full p-2 text-mute hover:bg-surface-2" aria-label="Remove route" onClick={() => { setShowRoute(false); setRouteId('') }}><X size={16} /></button>
          </div>
        )}
        {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-mute">
          <button type="button" className={`flex items-center gap-1.5 hover:text-ink ${showRoute ? 'text-accent' : ''}`} aria-pressed={showRoute} onClick={() => setShowRoute(!showRoute)}><RouteIcon size={15} /> Add Route</button>
          <label className="flex items-center gap-1.5 hover:text-ink">
            <Tag size={15} />
            <select className="max-w-40 cursor-pointer bg-transparent focus:outline-none" value={community} onChange={(e) => setCommunity(e.target.value)} aria-label="Post to community">
              <option value="">Everyone</option>
              {joined.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <select className="cursor-pointer rounded-md bg-surface-2 px-2 py-1 text-xs focus:outline-none" value={kind} onChange={(e) => setKind(e.target.value as PostType)} aria-label="Post type">
            {kinds.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <span className="ml-auto text-xs tabular-nums">{text.length}/{max}</span>
          <button className="btn btn-primary !px-6" disabled={!text.trim() || busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : 'Post'}</button>
        </div>
      </div>
    </form>
  )
}
