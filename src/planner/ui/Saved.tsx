import { useState } from 'react'
import { Clock, Pencil, Route as RouteIcon, Share2, Sparkles, Trash2, Undo2 } from 'lucide-react'
import { Modal } from '../../components/ui.tsx'
import { destById } from '../../data/destinations.ts'
import { summarize } from '../engine.ts'
import { hoursLabel } from '../format.ts'
import type { SavedPlan } from '../types.ts'
import { ProtoBadge } from './kit.tsx'

export function SavedList({ items, onOpen, onEditPrefs, onShare, onDelete, onSaveMeta, onPlan }: {
  items: SavedPlan[]
  onOpen: (s: SavedPlan) => void
  onEditPrefs: (s: SavedPlan) => void
  onShare: (s: SavedPlan) => void
  onDelete: (id: string) => void
  onSaveMeta: (id: string, name: string, notes: string) => void
  onPlan: () => void
}) {
  const [editing, setEditing] = useState<SavedPlan | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  if (items.length === 0) {
    return (
      <div className="card grid place-items-center gap-2 px-6 py-14 text-center">
        <RouteIcon size={38} className="text-ink/30" strokeWidth={1.4} />
        <div className="font-extrabold">No saved routes yet</div>
        <p className="max-w-sm text-sm text-mute">Generate a ride and tap <strong>Save ride</strong>. Saved routes live in this browser only — they aren’t synced to other devices.</p>
        <button className="btn btn-primary mt-2" onClick={onPlan}><Sparkles size={15} /> Plan a ride</button>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-mute">Saved on this device only (browser storage). Clearing site data removes them.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((it) => {
          const s = summarize(it.plan, it.prefs)
          const names = it.plan.points.map((p) => destById(p.destId)?.name)
          return (
            <article key={it.id} className="card flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-extrabold">{it.name}</h3>
                  <p className="text-xs text-mute">Saved {new Date(it.savedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                </div>
                <ProtoBadge />
              </div>
              <p className="mt-2 text-sm text-mute">{names.join(' → ')}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm"><span className="flex items-center gap-1.5"><RouteIcon size={14} className="text-accent" /> ~{s.km} km</span><span className="flex items-center gap-1.5 text-mute"><Clock size={14} /> ~{hoursLabel(s.totalHours)}</span><span className="text-mute">{s.difficulty}</span></div>
              {it.notes && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-sm">{it.notes}</p>}
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <button className="btn btn-primary !px-3.5 !py-2" onClick={() => onOpen(it)}>Open</button>
                <button className="btn btn-ghost !px-3.5 !py-2" onClick={() => onEditPrefs(it)}><Undo2 size={14} /> Edit preferences</button>
                <button className="btn btn-ghost !px-3 !py-2" aria-label={`Rename or add notes to ${it.name}`} onClick={() => setEditing(it)}><Pencil size={14} /></button>
                <button className="btn btn-ghost !px-3 !py-2" aria-label={`Share ${it.name}`} onClick={() => onShare(it)}><Share2 size={14} /></button>
                {confirm === it.id ? (
                  <button className="btn btn-danger !px-3 !py-2" onClick={() => { onDelete(it.id); setConfirm(null) }} onBlur={() => setConfirm(null)} autoFocus>Confirm delete</button>
                ) : (
                  <button className="btn btn-ghost !px-3 !py-2 hover:!text-bad" aria-label={`Delete ${it.name}`} onClick={() => setConfirm(it.id)}><Trash2 size={14} /></button>
                )}
              </div>
            </article>
          )
        })}
      </div>
      {editing && <MetaModal title="Edit saved route" initialName={editing.name} initialNotes={editing.notes} onClose={() => setEditing(null)} onSave={(n, t) => { onSaveMeta(editing.id, n, t); setEditing(null) }} cta="Save changes" />}
    </div>
  )
}

export function MetaModal({ title, initialName, initialNotes, onClose, onSave, cta }: { title: string; initialName: string; initialNotes: string; onClose: () => void; onSave: (name: string, notes: string) => void; cta: string }) {
  const [name, setName] = useState(initialName)
  const [notes, setNotes] = useState(initialNotes)
  return (
    <Modal title={title} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(name.trim(), notes) }}>
        <label className="block"><span className="mb-1.5 block text-xs font-semibold text-mute">Route name</span><input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-semibold text-mute">Personal notes (optional)</span><textarea className="input min-h-24" value={notes} maxLength={600} onChange={(e) => setNotes(e.target.value)} placeholder="Reminders, who’s coming, places to try…" /></label>
        <p className="text-xs text-mute">Saved in this browser only — not synced across devices.</p>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!name.trim()}>{cta}</button></div>
      </form>
    </Modal>
  )
}
