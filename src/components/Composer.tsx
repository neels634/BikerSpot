import { useEffect, useRef, useState } from 'react'
import { Loader2, Route as RouteIcon, Tag, X } from 'lucide-react'
import { PhotoButtons } from '../media/PhotoButtons'
import { prepareImage } from '../media/image'
import { POST_PHOTO_LIMIT } from '../media/paths'
import { removePhotos, uploadPhotos } from '../media/upload'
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

/** `initial*` prefill the form, e.g. Poster studio's "Post to Community" hands over the poster image and a caption. */
export function Composer({ onDone, defaultCommunity, initialText = '', initialKind = 'text', initialPhotos }: { onDone?: () => void; defaultCommunity?: string; initialText?: string; initialKind?: PostType; initialPhotos?: Blob[] }) {
  const session = useStore((s) => s.session)
  const communities = useCommunity((s) => s.communities)
  const memberships = useCommunity((s) => s.memberships)
  const publish = useCommunity((s) => s.publish)
  const [text, setText] = useState(initialText)
  const [community, setCommunity] = useState(defaultCommunity ?? '')
  const [routeId, setRouteId] = useState('')
  const [showRoute, setShowRoute] = useState(false)
  const [kind, setKind] = useState<PostType>(initialKind)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  // Photos are shrunk and stripped of metadata when picked; nothing is uploaded until the rider taps Post.
  const [photos, setPhotos] = useState<{ id: string; jpeg: Blob; url: string }[]>([])
  const [preparing, setPreparing] = useState(false)
  const urls = useRef<string[]>([])
  urls.current = photos.map((p) => p.url)
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || !initialPhotos?.length) return
    prefilled.current = true
    void addPhotos(initialPhotos)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function addPhotos(blobs: Blob[]) {
    setPreparing(true)
    setErr('')
    try {
      const room = POST_PHOTO_LIMIT - photos.length
      const ready: { id: string; jpeg: Blob; url: string }[] = []
      for (const b of blobs.slice(0, room)) {
        try {
          const jpeg = await prepareImage(b)
          ready.push({ id: crypto.randomUUID(), jpeg, url: URL.createObjectURL(jpeg) })
        } catch (e) {
          setErr(e instanceof Error ? e.message : 'Couldn’t use that photo.')
        }
      }
      if (blobs.length > room) setErr(`A post can have up to ${POST_PHOTO_LIMIT} photos.`)
      setPhotos((cur) => [...cur, ...ready].slice(0, POST_PHOTO_LIMIT))
    } finally {
      setPreparing(false)
    }
  }
  const dropPhoto = (id: string) => setPhotos((cur) => cur.filter((p) => { if (p.id === id) URL.revokeObjectURL(p.url); return p.id !== id }))
  const joined = communities.filter((c) => memberships[c.id] === 'active')
  const max = 500

  return (
    <form
      className={onDone ? '' : 'card p-3.5'}
      onSubmit={async (e) => {
        e.preventDefault()
        const invalid = validatePost(text, photos.length)
        if (invalid) return setErr(invalid)
        setBusy(true)
        setErr('')
        let uploaded: string[] = []
        try {
          uploaded = await uploadPhotos('post-images', photos.map((p) => p.jpeg))
          await publish({ content: text, communityId: community || null, routeId: routeId || null, type: kind === 'text' && routeId ? 'route' : kind, images: uploaded })
          photos.forEach((p) => URL.revokeObjectURL(p.url))
          setPhotos([])
          setText('')
          setRouteId('')
          setShowRoute(false)
          setKind('text')
          onDone?.()
        } catch (e2) {
          void removePhotos('post-images', uploaded) // don't leave files behind for a post that wasn't created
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
        {(photos.length > 0 || preparing) && (
          <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Photos to post">
            {photos.map((p, i) => (
              <li key={p.id} className="relative">
                <img src={p.url} alt={`Photo ${i + 1} to post`} className="h-20 w-20 rounded-lg border border-line object-cover sm:h-24 sm:w-24" />
                <button type="button" onClick={() => dropPhoto(p.id)} disabled={busy} aria-label={`Remove photo ${i + 1}`} className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink text-bg shadow"><X size={13} /></button>
              </li>
            ))}
            {preparing && <li className="grid h-20 w-20 place-items-center rounded-lg border border-dashed border-line sm:h-24 sm:w-24" role="status" aria-label="Preparing photo"><Loader2 size={18} className="animate-spin text-mute" /></li>}
          </ul>
        )}
        {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-mute">
          <PhotoButtons variant="link" max={POST_PHOTO_LIMIT - photos.length} disabled={busy || preparing} onPicked={(b) => void addPhotos(b)} onError={setErr} cameraLabel="Camera" galleryLabel="Photos" />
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
          <button className="btn btn-primary !px-6" disabled={(!text.trim() && photos.length === 0) || busy || preparing}>{busy ? <Loader2 size={15} className="animate-spin" /> : 'Post'}</button>
        </div>
      </div>
    </form>
  )
}
