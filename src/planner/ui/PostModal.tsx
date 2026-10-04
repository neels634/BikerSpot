import { useState } from 'react'
import { Modal } from '../../components/ui.tsx'
import { useStore } from '../../store.ts'

export function PostModal({ text, routeId, onClose }: { text: string; routeId?: string; onClose: () => void }) {
  const s = useStore()
  const [content, setContent] = useState(text)
  return (
    <Modal title="Post to Community" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!content.trim()) return; s.addPost({ content: content.trim(), routeId, type: routeId ? 'route' : 'ride' }); onClose() }}>
        <p className="text-sm text-mute">This publishes a post to the BikerSpot feed under your name. Edit the text first if you like.</p>
        <textarea className="input min-h-40" value={content} maxLength={500} onChange={(e) => setContent(e.target.value)} aria-label="Post text" />
        <div className="flex items-center justify-between text-xs text-mute"><span>{routeId ? 'Linked to the matching curated route.' : 'Planner routes are shared as text.'}</span><span className="tabular-nums">{content.length}/500</span></div>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!content.trim()}>Post</button></div>
      </form>
    </Modal>
  )
}
