import { useState } from 'react'
import { MessageSquareText, Send, Undo2 } from 'lucide-react'
import { REFINE_SUGGESTIONS } from '../catalog.ts'
import { ProtoBadge } from './kit.tsx'

export interface RefineEntry {
  id: string
  prompt: string
  applied: string[]
  matched: boolean
  diff?: string
}

export function Refine({ onRefine, busy, log, onUndo }: { onRefine: (text: string) => void; busy: boolean; log: RefineEntry[]; onUndo: () => void }) {
  const [text, setText] = useState('')
  const submit = (t: string) => { if (t.trim() && !busy) { onRefine(t.trim()); setText('') } }
  return (
    <section className="card p-4 sm:p-5" aria-labelledby="refine-h">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 id="refine-h" className="flex items-center gap-2 text-lg font-extrabold"><MessageSquareText size={18} className="text-accent" /> Refine this ride</h3>
        <ProtoBadge />
      </div>
      <p className="mb-3 text-sm text-mute">Tell the planner what to change in plain words. In this prototype, keywords are matched to preference changes and the route is rebuilt — it doesn’t understand free-form language yet.</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {REFINE_SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="chip" disabled={busy} onClick={() => submit(s)}>{s}</button>
        ))}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(text) }}>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Add a waterfall stop, avoid highways…" aria-label="Refinement instruction" maxLength={140} />
        <button className="btn btn-primary" disabled={busy || !text.trim()}><Send size={15} /> Refine</button>
      </form>
      <p className="mt-2 text-[11px] text-mute">Refining rebuilds the route from your preferences, so manual itinerary edits are reset. Use Undo to go back.</p>

      {log.length > 0 && (
        <ol className="mt-4 space-y-2" aria-live="polite">
          {log.map((e, i) => (
            <li key={e.id} className={`rounded-xl border px-3 py-2.5 text-sm ${e.matched ? 'border-line bg-surface-2' : 'border-warn/40 bg-[#fbf3de]'}`}>
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold">“{e.prompt}”</span>
                {i === 0 && e.matched && <button type="button" onClick={onUndo} className="flex shrink-0 items-center gap-1 text-xs font-semibold text-accent hover:underline"><Undo2 size={13} /> Undo</button>}
              </div>
              {e.matched ? (
                <>
                  <ul className="mt-1 space-y-0.5 text-xs text-mute">{e.applied.map((a) => <li key={a}>• {a}</li>)}</ul>
                  {e.diff && <p className="mt-1.5 text-xs font-semibold text-ink">{e.diff}</p>}
                </>
              ) : (
                <p className="mt-1 text-xs text-[#7a5a10]">I couldn’t map that to a change the prototype supports. Try one of the suggestions above, or mention things like highways, distance, breakfast, waterfalls, viewpoints or difficulty.</p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
