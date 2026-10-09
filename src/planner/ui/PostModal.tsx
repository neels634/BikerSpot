import { useState } from 'react'
import { Modal } from '../../components/ui.tsx'
import { useCommunity } from '../../community/store.ts'
import { validatePost } from '../../community/feed.ts'

export function PostModal({ text, routeId, onClose }: { text: string; routeId?: string; onClose: () => void }) {
  const publish = useCommunity((s) => s.publish)
  const [content, setContent] = useState(text)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="Post to Community" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          const invalid = validatePost(content)
          if (invalid) return setErr(invalid)
          setBusy(true)
          try {
            await publish({ content, routeId, type: routeId ? 'route' : 'ride' })
            onClose()
          } catch (e2) {
            setErr(e2 instanceof Error ? e2.message : 'Couldn’t publish your post. Try again.')
            setBusy(false)
          }
        }}
      >
        <p className="text-sm text-mute">This publishes a post to the BikerSpot feed under your name. Edit the text first if you like.</p>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
        <textarea className="input min-h-40" value={content} onChange={(e) => setContent(e.target.value)} aria-label="Post text" />
        <div className="flex items-center justify-between text-xs text-mute"><span>{routeId ? 'Linked to the matching curated route.' : 'Planner routes are shared as text.'}</span><span className={`tabular-nums ${content.trim().length > 500 ? 'text-bad' : ''}`}>{content.trim().length}/500</span></div>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!content.trim() || busy}>{busy ? 'Posting…' : 'Post'}</button></div>
      </form>
    </Modal>
  )
}
