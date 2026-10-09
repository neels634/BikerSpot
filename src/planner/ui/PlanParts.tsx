import type { ReactNode } from 'react'
import { Bookmark, Camera, Clock, Gauge, Mountain, Route as RouteIcon, Share2, ShieldAlert, Sunrise, Sunset, Users2 } from 'lucide-react'
import { destById } from '../../data/destinations.ts'
import { interestLabel, traitsOf } from '../catalog.ts'
import { STYLE_BLURB, STYLE_LABEL, keyPlaces, stopCount } from '../compare.ts'
import { hoursLabel } from '../format.ts'
import type { InterestId, Plan, PlanSummary, RidePrefs } from '../types.ts'
import { ProtoBadge } from './kit.tsx'

const DIFF_TONE = { Easy: 'bg-good-soft text-good-ink', Moderate: 'bg-warn-soft text-warn-ink', Challenging: 'bg-bad-soft text-bad' } as const

export const Tile = ({ icon, label, value, sub }: { icon: ReactNode; label: string; value: ReactNode; sub?: string }) => (
  <div className="rounded-xl bg-surface-2 p-3">
    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-mute">{icon} {label}</div>
    <div className="mt-1 text-xl font-extrabold leading-tight sm:text-2xl">{value}</div>
    {sub && <div className="mt-0.5 text-[11px] text-mute">{sub}</div>}
  </div>
)

export function PlanHeader({ plan, summary, prefs, name, saveState, onSave, onShare, onPost }: { plan: Plan; summary: PlanSummary; prefs: RidePrefs; name: string; saveState: 'new' | 'saved' | 'changed'; onSave: () => void; onShare: () => void; onPost: () => void }) {
  const names = plan.points.map((p) => destById(p.destId)?.name)
  const start = names[0]
  const dest = plan.points.find((p) => p.kind === 'destination')
  const basis = summary.distanceBasis === 'routed' ? 'road routing (OSM)' : summary.distanceBasis === 'curated' ? 'sample route data' : summary.distanceBasis === 'mixed' ? 'road routing + estimates' : 'estimates'
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <span className="tag bg-accent-soft text-accent-ink">{STYLE_LABEL[plan.style]} route</span>
            <span className={`tag ${DIFF_TONE[summary.difficulty]}`}><Mountain size={10} /> {summary.difficulty}</span>
            <ProtoBadge />
          </div>
          <h2 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{name}</h2>
          <p className="mt-1 text-sm text-mute">
            {start}{prefs.destMode === 'loop' ? ' · circular ride' : dest ? ` → ${destById(dest.destId)?.name}` : ''}{plan.points[plan.points.length - 1].kind === 'end' && prefs.destMode !== 'loop' ? ' and back' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={`btn ${saveState === 'saved' ? 'btn-primary' : 'btn-ghost'}`} onClick={onSave} aria-pressed={saveState === 'saved'}><Bookmark size={15} fill={saveState === 'saved' ? 'currentColor' : 'none'} /> {saveState === 'saved' ? 'Saved' : saveState === 'changed' ? 'Update saved route' : 'Save ride'}</button>
          <button className="btn btn-ghost" onClick={onShare}><Share2 size={15} /> Share</button>
          <button className="btn btn-ghost" onClick={onPost}><Users2 size={15} /> Post to Community</button>
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-mute">{overview(plan, summary, prefs)}</p>
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Tile icon={<RouteIcon size={13} />} label="Distance" value={`~${summary.km} km`} sub={`from ${basis}`} />
        <Tile icon={<Clock size={13} />} label="Riding time" value={`~${hoursLabel(summary.rideHours)}`} sub={`~${hoursLabel(summary.totalHours)} with stops`} />
        <Tile icon={<Gauge size={13} />} label="Difficulty" value={summary.difficulty} sub={`planner rating · for a${prefs.experience === 'advanced' || prefs.experience === 'experienced' || prefs.experience === 'intermediate' ? 'n' : ''} ${prefs.experience} rider`} />
        <Tile icon={<Mountain size={13} />} label="Itinerary" value={`${summary.days.length} day${summary.days.length === 1 ? '' : 's'}`} sub={`${stopCount(plan)} optional stop${stopCount(plan) === 1 ? '' : 's'}`} />
      </div>
    </div>
  )
}

function overview(plan: Plan, s: PlanSummary, p: RidePrefs): string {
  const via = plan.points.filter((x) => x.kind === 'waypoint').map((x) => destById(x.destId)?.name)
  const end = plan.points.find((x) => x.kind === 'destination')
  const interests = p.interests.slice(0, 3).map((i) => interestLabel(i).toLowerCase())
  const road = s.roadMix[0] ? `Mostly ${s.roadMix.slice().sort((a, b) => b.km - a.km)[0].road.toLowerCase()} by the prototype’s classification.` : ''
  return `${plan.style === 'scenic' ? 'Built around' : plan.style === 'fastest' ? 'Kept short, with a nod to' : 'Balances time against'} ${interests.length ? interests.join(', ') : 'your preferences'}. ${
    via.length ? `Passes ${via.join(', ')}${end ? ` on the way to ${destById(end.destId)?.name}` : ''}.` : end ? `A straight run to ${destById(end.destId)?.name}.` : ''
  } ${road} Planned by the prototype’s rules — distances are road-routed (OpenStreetMap); times exclude traffic.`
}

export function AltCards({ plans, selectedId, onSelect, diffs, summaries }: { plans: Plan[]; selectedId: string; onSelect: (id: string) => void; diffs: Record<string, string[]>; summaries: Record<string, PlanSummary> }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-lg font-extrabold">Route options {plans.length > 1 && <span className="text-sm font-medium text-mute">· {plans.length} to compare</span>}</h3>
      </div>
      <div className={`grid grid-cols-[minmax(0,1fr)] gap-3 ${plans.length === 3 ? 'md:grid-cols-3' : plans.length === 2 ? 'md:grid-cols-2' : ''}`} role="radiogroup" aria-label="Route alternatives">
        {plans.map((pl) => {
          const s = summaries[pl.id]
          const on = pl.id === selectedId
          return (
            <button key={pl.id} role="radio" aria-checked={on} onClick={() => onSelect(pl.id)} className={`card flex flex-col p-3.5 text-left transition-all ${on ? 'border-accent ring-2 ring-accent/50' : 'hover:-translate-y-0.5 hover:shadow-md'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="tag bg-accent-soft text-accent-ink">{STYLE_LABEL[pl.style]}</span>
                <span className={`tag ${DIFF_TONE[s.difficulty]}`}>{s.difficulty}</span>
              </div>
              <div className="mt-2 text-[15px] font-extrabold leading-snug">{pl.name}</div>
              <div className="mt-0.5 text-[11px] text-mute">{STYLE_BLURB[pl.style]}</div>
              <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
                <span className="flex items-center gap-1"><RouteIcon size={13} className="text-accent" /> ~{s.km} km</span>
                <span className="flex items-center gap-1 text-mute"><Clock size={13} /> ~{hoursLabel(s.totalHours)}</span>
              </div>
              <div className="mt-2 text-xs text-mute">Key places: {keyPlaces(pl).join(' · ') || '—'}</div>
              {(diffs[pl.id] ?? []).length > 0 && (
                <ul className="mt-2.5 space-y-0.5 border-t border-line pt-2 text-[11px] text-mute">{diffs[pl.id].slice(0, 2).map((d) => <li key={d}>{d}</li>)}</ul>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

const SCENIC: InterestId[] = ['scenic', 'photo', 'waterfall', 'lake', 'sunrise', 'sunset', 'forest', 'coastal', 'hidden']

export function Highlights({ plan, summary }: { plan: Plan; summary: PlanSummary }) {
  const places = plan.points.filter((x) => x.kind === 'waypoint' || x.kind === 'destination')
  const scenic = places.filter((x) => traitsOf(x.destId).some((t) => SCENIC.includes(t)))
  const photo = places.filter((x) => traitsOf(x.destId).includes('photo'))
  const rise = places.filter((x) => traitsOf(x.destId).includes('sunrise'))
  const set = places.filter((x) => traitsOf(x.destId).includes('sunset'))
  const max = Math.max(...summary.roadMix.map((r) => r.km), 1)
  return (
    <div className="space-y-5">
      <section>
        <h3 className="mb-2 text-sm font-extrabold">Scenic highlights</h3>
        {scenic.length === 0 ? <p className="text-sm text-mute">No standout scenic places tagged on this route.</p> : (
          <ul className="space-y-2">{scenic.map((pt) => {
            const d = destById(pt.destId)!
            return (
              <li key={pt.id} className="rounded-xl border border-line bg-surface p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-bold">{d.name}</span><span className="text-xs text-mute">{d.category}</span></div>
                <p className="mt-0.5 text-sm text-mute">{d.blurb}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">{traitsOf(pt.destId).filter((t) => SCENIC.includes(t)).map((t) => <span key={t} className="tag bg-surface-2 text-mute">{interestLabel(t)}</span>)}</div>
              </li>
            )
          })}</ul>
        )}
      </section>
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold"><Camera size={15} /> Photography points</h3>
        {photo.length === 0 ? <p className="text-sm text-mute">No places on this route are tagged as photo spots.</p> : (
          <ul className="space-y-1 text-sm text-mute">{photo.map((x) => <li key={x.id}>• <strong className="text-ink">{destById(x.destId)?.name}</strong> — tagged as a photo spot by place type ({destById(x.destId)?.category.toLowerCase()}).</li>)}</ul>
        )}
        {(rise.length > 0 || set.length > 0) && (
          <div className="mt-2 grid gap-1 text-xs text-mute">
            {rise.length > 0 && <p className="flex items-start gap-1.5"><Sunrise size={14} className="mt-0.5 shrink-0 text-accent" /> Sunrise candidates: {rise.map((x) => destById(x.destId)?.name).join(', ')}. Check the local sunrise time and plan to arrive before first light.</p>}
            {set.length > 0 && <p className="flex items-start gap-1.5"><Sunset size={14} className="mt-0.5 shrink-0 text-accent" /> Sunset candidates: {set.map((x) => destById(x.destId)?.name).join(', ')}. Check the local sunset time — don’t ride ghats in the dark if you can avoid it.</p>}
          </div>
        )}
      </section>
      <section>
        <h3 className="mb-1 text-sm font-extrabold">Road-type breakdown</h3>
        <p className="mb-2 text-[11px] text-mute">Indicative — classified from place types and the sample route library, not from surveyed road data.</p>
        <div className="space-y-1.5">{summary.roadMix.map((r) => (
          <div key={r.road} className="flex items-center gap-2 text-xs">
            <span className="w-24 shrink-0 text-mute">{r.road}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-accent" style={{ width: `${(r.km / max) * 100}%` }} /></span>
            <span className="w-20 shrink-0 text-right tabular-nums">~{r.km} km · {r.pct}%</span>
          </div>
        ))}</div>
      </section>
    </div>
  )
}

export function SafetyNotes({ summary, prefs }: { summary: PlanSummary; prefs: RidePrefs }) {
  const ghat = summary.roadMix.find((r) => r.road === 'Ghat road')?.pct ?? 0
  const general = [
    'Check the weather and road status before you leave — the prototype has no live traffic, closure or road-condition data.',
    'Wear a certified helmet, jacket, gloves and boots; carry water, rain gear and a basic puncture kit.',
    'Tell someone your plan and keep your phone charged. Download offline maps for stretches with weak signal.',
    ghat > 25 && 'On ghat sections: use engine braking downhill, stay wide of blind curves, and expect fog or slippery patches after rain.',
    prefs.experience === 'beginner' && 'Keep a relaxed pace and stop for a break about every 90 minutes.',
    summary.days.length > 1 && 'Book overnight stays in advance and aim to finish each day before dusk.',
  ].filter(Boolean) as string[]
  return (
    <div className="space-y-4">
      {summary.warnings.length > 0 && (
        <ul className="space-y-2">{summary.warnings.map((w, i) => (
          <li key={i} className={`flex gap-2 rounded-xl border px-3 py-2.5 text-sm ${w.level === 'caution' ? 'border-warn/40 bg-warn-soft text-warn-ink' : 'border-line bg-surface-2 text-mute'}`}>
            <ShieldAlert size={16} className="mt-0.5 shrink-0" /> <span>{w.text}</span>
          </li>
        ))}</ul>
      )}
      <div>
        <h3 className="mb-2 text-sm font-extrabold">Safety recommendations</h3>
        <ul className="space-y-1.5 text-sm text-mute">{general.map((g) => <li key={g} className="flex gap-2"><span className="text-accent">▸</span> {g}</li>)}</ul>
      </div>
      <p className="text-[11px] text-mute">This is general riding guidance, not verified safety information for this specific route.</p>
    </div>
  )
}

export function CompareTable({ plans, summaries, diffs }: { plans: Plan[]; summaries: Record<string, PlanSummary>; diffs: Record<string, string[]> }) {
  const rows: [string, (p: Plan) => ReactNode][] = [
    ['Distance', (p) => `~${summaries[p.id].km} km`],
    ['Riding time', (p) => `~${hoursLabel(summaries[p.id].rideHours)}`],
    ['Total with stops', (p) => `~${hoursLabel(summaries[p.id].totalHours)}`],
    ['Days', (p) => summaries[p.id].days.length],
    ['Difficulty', (p) => summaries[p.id].difficulty],
    ['Optional stops', (p) => stopCount(p)],
    ['Ghat road share', (p) => `${summaries[p.id].roadMix.find((r) => r.road === 'Ghat road')?.pct ?? 0}%`],
    ['Key places', (p) => keyPlaces(p, 4).join(', ')],
    ['How it differs', (p) => <ul className="space-y-1">{(diffs[p.id] ?? []).map((d) => <li key={d}>{d}</li>)}</ul>],
  ]
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr><th className="w-32 border-b border-line py-2 pr-3 text-left text-xs font-semibold text-mute" />{plans.map((p) => <th key={p.id} className="border-b border-line px-2 py-2 text-left"><div className="text-[11px] font-semibold uppercase tracking-wider text-accent">{STYLE_LABEL[p.style]}</div><div className="text-[13px] font-extrabold leading-snug">{p.name}</div></th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([label, f]) => (
            <tr key={label}><th scope="row" className="border-b border-line py-2 pr-3 text-left align-top text-xs font-semibold text-mute">{label}</th>{plans.map((p) => <td key={p.id} className="border-b border-line px-2 py-2 align-top text-[13px]">{f(p)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-mute">Differences are computed from the numbers above. The planner doesn’t claim any option is objectively best or safest.</p>
    </div>
  )
}
