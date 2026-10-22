// AI Ride Planner — replaces the old Explore search page at /explore.
// Flow: set preferences → generate → explore the map → review the itinerary → refine → save or share.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, FlaskConical, Image as ImageIcon, Loader2, RefreshCw, Sparkles, TriangleAlert } from 'lucide-react'
import { Tabs } from '../../components/ui.tsx'
import { Scene } from '../../components/Scene.tsx'
import { useStore } from '../../store.ts'
import { differences } from '../compare.ts'
import { addStop, summarize } from '../engine.ts'
import { hoursLabel } from '../format.ts'
import { plannerProvider } from '../provider.ts'
import { refinePrefs } from '../refine.ts'
import { curatedRouteIdFor, shareText } from '../share.ts'
import { defaultPrefs, normalizePrefs, useMySavedPlans, usePlannerStore } from '../store.ts'
import type { Plan, PlannerErrorCode, PlanSummary, RidePrefs, RideStyle, SavedPlan } from '../types.ts'
import { Connect } from '../ui/Connect.tsx'
import { Itinerary } from '../ui/Itinerary.tsx'
import { Meetup } from '../ui/Meetup.tsx'
import { AltCards, CompareTable, Highlights, PlanHeader, SafetyNotes } from '../ui/PlanParts.tsx'
import { PlannerMapView } from '../ui/PlannerMapView.tsx'
import { PrefsForm } from '../ui/PrefsForm.tsx'
import { Refine, type RefineEntry } from '../ui/Refine.tsx'
import { SpotsAlong } from '../ui/SpotsAlong.tsx'
import { PostModal } from '../ui/PostModal.tsx'
import { MetaModal, SavedList } from '../ui/Saved.tsx'

interface Result { plans: Plan[]; selectedId: string; prefs: RidePrefs; notes: string[] }
type Status = 'idle' | 'loading' | 'ready' | 'error'
type InfoTab = 'along' | 'itinerary' | 'highlights' | 'safety' | 'compare'

const STEPS = ['Reading your preferences', 'Shortlisting places that fit', 'Looking up road distances and times', 'Building your itinerary']
const QUICK_STARTS: { title: string; sub: string; patch: Partial<RidePrefs> }[] = [
  { title: 'Western Ghats day ride', sub: 'Scenic, curvy, full day', patch: { destMode: 'nearby', tripType: 'round', distance: '100-200', duration: 'full', interests: ['scenic', 'mountain', 'curvy'] } },
  { title: 'Konkan weekend', sub: 'Coastal, 2 days, one-way', patch: { destMode: 'specific', destText: 'Konkan', tripType: 'oneway', distance: '300-500', duration: 'weekend', interests: ['coastal', 'scenic', 'sunset'] } },
  { title: 'Sunrise fort run', sub: 'Early start, half day', patch: { destMode: 'nearby', tripType: 'round', distance: '50-100', duration: 'half', interests: ['sunrise', 'history', 'photo'] } },
  { title: 'Waterfall & forest loop', sub: 'Circular, hidden gems', patch: { destMode: 'loop', tripType: 'round', distance: '100-200', duration: 'full', interests: ['waterfall', 'forest', 'hidden'] } },
]

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export default function PlannerPage() {
  const s = useStore()
  const saved = useMySavedPlans()
  const store = usePlannerStore()
  const [tab, setTab] = useState<'plan' | 'meetup' | 'saved'>('plan')
  const [prefs, setPrefs] = useState<RidePrefs>(() => normalizePrefs(store.prefs))
  const [status, setStatus] = useState<Status>('idle')
  const [step, setStep] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<{ code: PlannerErrorCode; message: string; suggestions?: string[] } | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [infoTab, setInfoTab] = useState<InfoTab>('itinerary')
  const [log, setLog] = useState<RefineEntry[]>([])
  const [history, setHistory] = useState<{ prefs: RidePrefs; result: Result | null }[]>([])
  const [saveOpen, setSaveOpen] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const req = useRef(0)
  const resultsRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const formRef = useRef<HTMLDivElement>(null)
  const [params, setParams] = useSearchParams()

  // /explore?tab=saved opens the Saved routes tab (linked from Home's "Discover Places").
  const wantsSaved = params.get('tab') === 'saved'
  useEffect(() => { if (wantsSaved) setTab('saved') }, [wantsSaved])

  // /explore?route=BSR0123 opens a route-library route with its exact stop order (library data is loaded on demand).
  const libRoute = params.get('route')
  useEffect(() => {
    if (!libRoute) return
    let live = true
    void import('../library.ts').then(({ libraryRouteById, itineraryFor }) => {
      if (!live) return
      const r = libraryRouteById(libRoute)
      if (!r) { s.say(`Route ${libRoute} isn't in the route library`); return }
      const it = itineraryFor(r, normalizePrefs(store.prefs))
      req.current++
      setPrefs(it.prefs)
      setResult({ plans: [it.plan], selectedId: it.plan.id, prefs: it.prefs, notes: [`Opened ${r.id} from the route library — exact stop order, road-routed distances. Refine to explore other options.`] })
      setStatus('ready'); setLog([]); setHistory([]); setActiveId(null); setInfoTab('itinerary'); setTab('plan')
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ block: 'start' }))
      setParams((p) => { const n = new URLSearchParams(p); n.delete('route'); return n }, { replace: true })
    })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libRoute])

  useEffect(() => {
    if (status !== 'loading') return
    setStep(0)
    const t = setInterval(() => setStep((n) => Math.min(n + 1, STEPS.length - 1)), 320)
    return () => clearInterval(t)
  }, [status])

  const summaries = useMemo(() => {
    const m: Record<string, PlanSummary> = {}
    if (result) for (const p of result.plans) m[p.id] = summarize(p, result.prefs)
    return m
  }, [result])
  const diffs = useMemo(() => (result && result.plans.length > 1 ? differences(result.plans, result.prefs) : {}), [result])
  const plan = result?.plans.find((p) => p.id === result.selectedId) ?? null
  const summary = plan ? summaries[plan.id] : null
  const savedItem = plan ? saved.find((x) => x.plan.id === plan.id) : undefined
  const saveState: 'new' | 'saved' | 'changed' = !savedItem ? 'new' : JSON.stringify(savedItem.plan) === JSON.stringify(plan) ? 'saved' : 'changed'

  /** Runs the provider. `keepStyle` keeps the same alternative selected after a refinement. */
  async function generate(p: RidePrefs, opts?: { keepStyle?: RideStyle; onDone?: (r: Result) => void; onFail?: () => void }) {
    const id = ++req.current
    store.setPrefs(p)
    setStatus('loading')
    setError(null)
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }))
    const res = await plannerProvider.generate(p)
    if (id !== req.current) return // a newer request superseded this one
    if (!res.ok) {
      setError({ code: res.code, message: res.message, suggestions: res.suggestions })
      setStatus('error')
      opts?.onFail?.()
      return
    }
    const chosen = res.plans.find((x) => x.style === opts?.keepStyle) ?? res.plans[0]
    const r: Result = { plans: res.plans, selectedId: chosen.id, prefs: p, notes: res.notes }
    setResult(r)
    setActiveId(null)
    setInfoTab(p.destMode === 'specific' ? 'along' : 'itinerary')
    setStatus('ready')
    opts?.onDone?.(r)
    setTimeout(() => headingRef.current?.focus({ preventScroll: true }), 50)
  }

  const onGenerate = () => { setLog([]); setHistory([]); void generate(prefs) }

  const edit = (next: Plan) => result && setResult({ ...result, plans: result.plans.map((x) => (x.id === next.id ? next : x)) })

  function refine(text: string) {
    if (!result || !plan || !summary) return
    const out = refinePrefs(result.prefs, text, summary.km)
    const entry = { id: Math.random().toString(36).slice(2), prompt: text }
    if (!out.matched) { setLog((l) => [{ ...entry, applied: [], matched: false }, ...l]); return }
    const before = { km: summary.km, hours: summary.totalHours, stops: plan.points.filter((x) => x.kind === 'waypoint').length }
    const snapshot = { prefs, result }
    setPrefs(out.prefs)
    void generate(out.prefs, {
      keepStyle: plan.style,
      onDone: (r) => {
        const np = r.plans.find((x) => x.id === r.selectedId)!
        const ns = summarize(np, r.prefs)
        const stops = np.points.filter((x) => x.kind === 'waypoint').length
        const diff = `Now ~${ns.km} km (was ~${before.km}) · ~${hoursLabel(ns.totalHours)} with stops (was ~${hoursLabel(before.hours)}) · ${stops} optional stop${stops === 1 ? '' : 's'} (was ${before.stops})`
        setLog((l) => [{ ...entry, applied: out.applied, matched: true, diff }, ...l])
        setHistory((h) => [snapshot, ...h])
      },
      onFail: () => { setPrefs(snapshot.prefs); setResult(snapshot.result); setStatus(snapshot.result ? 'ready' : 'idle') },
    })
  }

  function undoRefine() {
    const prev = history[0]
    if (!prev) return
    req.current++
    setPrefs(prev.prefs)
    store.setPrefs(prev.prefs)
    setResult(prev.result)
    setStatus(prev.result ? 'ready' : 'idle')
    setHistory((h) => h.slice(1))
    setLog((l) => l.slice(1))
    s.say('Refinement undone')
  }

  function share(name: string, pl: Plan, sm: PlanSummary) {
    const text = shareText(name, pl, sm)
    if (navigator.share) navigator.share({ title: name, text }).catch(() => {})
    else navigator.clipboard?.writeText(text).then(() => s.say('Ride summary copied to clipboard'), () => s.say('Couldn’t copy — select and copy the summary manually'))
  }

  const openSaved = (it: SavedPlan) => {
    req.current++
    setPrefs(it.prefs)
    setResult({ plans: [it.plan], selectedId: it.plan.id, prefs: it.prefs, notes: ['Opened from Saved routes. Refine to explore other options.'] })
    setStatus('ready')
    setLog([]); setHistory([]); setActiveId(null); setInfoTab('itinerary'); setTab('plan')
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ block: 'start' }))
  }
  const editSavedPrefs = (it: SavedPlan) => {
    setPrefs(it.prefs)
    setTab('plan')
    s.say('Preferences loaded — adjust them and tap Generate My Ride')
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: 'start' }))
  }

  const start = (patch: Partial<RidePrefs>) => { const p = { ...prefs, must: [], breakfast: false, ...patch }; setPrefs(p); setLog([]); setHistory([]); void generate(p) }

  const savedSuffix = saved.length ? ` (${saved.length})` : ''
  const pillBase = 'rounded-full px-4 py-1.5 text-sm font-semibold transition-colors'

  return (
    <div className="space-y-4">
      <nav aria-label="AI Ride Planner sections" className="flex flex-wrap gap-1.5">
        <button onClick={() => setTab('plan')} aria-current={tab === 'plan' ? 'page' : undefined} className={`${pillBase} ${tab === 'plan' ? 'bg-accent text-white' : 'bg-night-2 text-white/75 hover:bg-white/10'}`}>Plan a ride</button>
        <button onClick={() => setTab('meetup')} aria-current={tab === 'meetup' ? 'page' : undefined} className={`${pillBase} ${tab === 'meetup' ? 'bg-accent text-white' : 'bg-night-2 text-white/75 hover:bg-white/10'}`}>Meet-up <span className="ml-1 rounded bg-white/20 px-1 text-[9px] font-extrabold uppercase tracking-wider">New</span></button>
        <button onClick={() => setTab('saved')} aria-current={tab === 'saved' ? 'page' : undefined} className={`${pillBase} ${tab === 'saved' ? 'bg-accent text-white' : 'bg-night-2 text-white/75 hover:bg-white/10'}`}>Saved routes{savedSuffix}</button>
        <Link to="/explore/routes" className={`${pillBase} bg-night-2 text-white/75 hover:bg-white/10`}>Route library <span className="ml-1 rounded bg-white/20 px-1 text-[9px] font-extrabold uppercase tracking-wider">1,000</span></Link>
        <Link to="/explore/passport" className={`${pillBase} bg-night-2 text-white/75 hover:bg-white/10`}>Bike Passport</Link>
      </nav>

      <Scene slot="hero-explore" tone="forest" shade="left" className="h-72 rounded-2xl sm:h-80">
        <div className="flex h-full flex-col justify-center p-7 text-white sm:p-10">
          <span className="mb-3 inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-black/35 px-3 py-1 text-[11px] font-semibold tracking-[.18em] backdrop-blur">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-2 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-accent-2" /></span>
            <Sparkles size={12} /> SMART PLANNING · PROTOTYPE
          </span>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">AI Ride Planner</h1>
          <p className="mt-3 max-w-lg text-sm text-white/90 sm:text-[15px]">Your next adventure, intelligently planned. Discover scenic roads, hidden destinations, and unforgettable motorcycle journeys tailored to your riding style.</p>
          <div className="mt-5"><a href="#planner-form" className="btn btn-primary !px-6 shadow-lg shadow-black/30" onClick={(e) => { e.preventDefault(); setTab('plan'); formRef.current?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }) }}><Sparkles size={16} /> Plan my ride</a></div>
        </div>
        <PlanningGlyph />
      </Scene>

      <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-night-2 px-3.5 py-2.5 text-xs text-white/70">
        <FlaskConical size={14} className="mt-0.5 shrink-0 text-accent-2" />
        <span>Prototype planner: routes are built by rules (<strong className="text-white">no AI model</strong>) from BikerSpot’s Maharashtra place list. Distances are <strong className="text-white">road-routed on OpenStreetMap</strong> and times are engine drive times without traffic; there is <strong className="text-white">no live traffic, weather or road-closure data</strong>. Always check conditions before you ride.</span>
      </div>

      {tab === 'meetup' ? (
        <Meetup onPlanFromSpot={(patch) => { setPrefs({ ...prefs, ...patch }); setTab('plan'); s.say('Meetup spot set as your start — adjust and tap Generate My Ride'); requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: 'start' })) }} />
      ) : tab === 'saved' ? (
        <div className="rounded-2xl bg-bg p-4 sm:p-5">
          <h2 className="mb-3 text-xl font-extrabold">Saved routes</h2>
          <SavedList
            items={saved}
            onOpen={openSaved}
            onEditPrefs={editSavedPrefs}
            onShare={(it) => share(it.name, it.plan, summarize(it.plan, it.prefs))}
            onDelete={(id) => { store.deleteSaved(id); s.say('Saved route deleted') }}
            onSaveMeta={(id, name, notes) => { store.updateSaved(id, { name, notes }); s.say('Saved route updated') }}
            onPlan={() => setTab('plan')}
          />
        </div>
      ) : (
        <>
          <div ref={formRef} id="planner-form" className="scroll-mt-20">
            <PrefsForm prefs={prefs} onChange={setPrefs} onGenerate={onGenerate} onReset={() => { setPrefs(defaultPrefs()); s.say('Preferences reset') }} busy={status === 'loading'} />
          </div>

          <div ref={resultsRef} className="scroll-mt-20 rounded-2xl bg-bg p-4 sm:p-5" aria-live="polite" aria-busy={status === 'loading'}>
            {status === 'idle' && <Idle onStart={start} />}
            {status === 'loading' && <Loading step={step} />}
            {status === 'error' && error && (
              <div className="card grid place-items-center gap-2 px-6 py-12 text-center" role="alert">
                <TriangleAlert size={34} className="text-warn" />
                <div className="text-lg font-extrabold">{error.code === 'rate-limited' ? 'The planner is busy' : error.code === 'unavailable' ? 'Planner unavailable' : 'We couldn’t plan that yet'}</div>
                <p className="max-w-md text-sm text-mute">{error.message}</p>
                {error.suggestions && (
                  <div className="mt-1 flex flex-wrap justify-center gap-2">
                    {error.suggestions.map((sg) => (
                      <button key={sg} className="chip" onClick={() => setPrefs(error.code === 'unresolved-start' ? { ...prefs, startText: sg } : { ...prefs, destText: sg })}>Use {sg}</button>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex gap-2">
                  <button className="btn btn-primary" onClick={onGenerate}><RefreshCw size={15} /> Try again</button>
                  {result && <button className="btn btn-ghost" onClick={() => setStatus('ready')}>Back to my last ride</button>}
                </div>
              </div>
            )}
            {status === 'ready' && result && plan && summary && (
              <div className="space-y-5">
                <h2 ref={headingRef} tabIndex={-1} className="sr-only">Your ride plan: {plan.name}</h2>
                {result.notes.length > 0 && (
                  <ul className="space-y-1 rounded-xl border border-warn/40 bg-warn-soft px-3.5 py-2.5 text-sm text-warn-ink">{result.notes.map((n) => <li key={n} className="flex gap-2"><TriangleAlert size={15} className="mt-0.5 shrink-0" /> {n}</li>)}</ul>
                )}
                <PlanHeader
                  plan={plan}
                  summary={summary}
                  prefs={result.prefs}
                  name={savedItem?.name ?? plan.name}
                  saveState={saveState}
                  onSave={() => {
                    if (saveState === 'saved') { s.say('Already saved — find it under Saved routes'); return }
                    if (savedItem) { store.updateSaved(savedItem.id, { plan, prefs: result.prefs }); s.say('Saved route updated'); return }
                    setSaveOpen(true)
                  }}
                  onShare={() => share(savedItem?.name ?? plan.name, plan, summary)}
                  onPost={() => setPostOpen(true)}
                />
                {savedItem && saveState === 'saved' && <Link to={`/poster?plan=${savedItem.id}`} className="-mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"><ImageIcon size={15} /> Make a poster of this route</Link>}

                {result.plans.length > 0 && <AltCards plans={result.plans} selectedId={plan.id} onSelect={(id) => { setResult({ ...result, selectedId: id }); setActiveId(null) }} diffs={diffs} summaries={summaries} />}

                <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2 [&>*]:min-w-0">
                  <div className="card h-[380px] overflow-hidden sm:h-[460px] xl:sticky xl:top-20 xl:h-[600px] xl:self-start">
                    <PlannerMapView
                      points={plan.points}
                      alternatives={result.plans.filter((x) => x.id !== plan.id).map((x) => ({ id: x.id, label: `${x.name} (alternative)`, destIds: x.points.map((p) => p.destId) }))}
                      services={summary.services}
                      activeId={activeId}
                      onSelect={(id) => { setActiveId(id); setInfoTab('itinerary') }}
                      onAddPlace={(destId) => { edit(addStop(plan, result.prefs, destId)); s.say('Stop added — route recalculated') }}
                    />
                  </div>
                  <div className="card p-4 sm:p-5">
                    <Tabs<InfoTab>
                      tabs={[...(result.prefs.destMode === 'specific' ? [{ id: 'along' as const, label: 'Spots along the way' }] : []), { id: 'itinerary', label: 'Itinerary' }, { id: 'highlights', label: 'Highlights' }, { id: 'safety', label: `Safety & notes${summary.warnings.some((w) => w.level === 'caution') ? ' ●' : ''}` }, ...(result.plans.length > 1 ? [{ id: 'compare' as const, label: 'Compare' }] : [])]}
                      value={infoTab}
                      onChange={setInfoTab}
                    />
                    {infoTab === 'along' && result.prefs.destMode === 'specific' && <SpotsAlong plan={plan} prefs={result.prefs} onChange={(next) => { edit(next); s.say(next.points.length > plan.points.length ? 'Stop added — route recalculated' : 'Stop removed — route recalculated') }} onPrefs={(patch) => { const np = { ...result.prefs, ...patch }; setResult({ ...result, prefs: np }); setPrefs((cur) => ({ ...cur, ...patch })); store.setPrefs({ ...prefs, ...patch }) }} />}
                    {infoTab === 'itinerary' && <Itinerary plan={plan} prefs={result.prefs} summary={summary} activeId={activeId} onActive={setActiveId} onChange={edit} />}
                    {infoTab === 'highlights' && <Highlights plan={plan} summary={summary} />}
                    {infoTab === 'safety' && <SafetyNotes summary={summary} prefs={result.prefs} />}
                    {infoTab === 'compare' && <CompareTable plans={result.plans} summaries={summaries} diffs={diffs} />}
                  </div>
                </div>

                <Refine onRefine={refine} busy={status !== 'ready'} log={log} onUndo={undoRefine} />
                <Connect plan={plan} wantsOrganized={result.prefs.group === 'organized'} />
              </div>
            )}
          </div>
        </>
      )}

      {saveOpen && plan && result && (
        <MetaModal title="Save this ride" initialName={plan.name} initialNotes="" cta="Save ride" onClose={() => setSaveOpen(false)} onSave={(name, notes) => { store.savePlan(plan, result.prefs, name, notes); setSaveOpen(false); s.say('Ride saved on this device') }} />
      )}
      {postOpen && plan && summary && <PostModal text={shareText(savedItem?.name ?? plan.name, plan, summary)} routeId={curatedRouteIdFor(plan)} onClose={() => setPostOpen(false)} />}
    </div>
  )
}

function Idle({ onStart }: { onStart: (patch: Partial<RidePrefs>) => void }) {
  return (
    <div>
      <div className="card px-5 py-8 text-center">
        <Sparkles size={34} className="mx-auto mb-2 text-accent" strokeWidth={1.5} />
        <div className="text-lg font-extrabold">Your route will appear here</div>
        <p className="mx-auto mt-1 max-w-lg text-sm text-mute">Set your preferences above and tap <strong>Generate My Ride</strong>. You’ll get a route name, map, day-by-day itinerary, alternatives to compare, and a way to refine it in plain words.</p>
        <ol className="mx-auto mt-5 grid max-w-3xl gap-2 text-left text-xs text-mute sm:grid-cols-3 lg:grid-cols-6">
          {['Set preferences', 'Generate a route', 'Explore the map', 'Review the itinerary', 'Refine it', 'Save or share'].map((t, i) => (
            <li key={t} className="flex items-center gap-2 rounded-lg bg-surface-2 px-2.5 py-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-[10px] font-extrabold text-white">{i + 1}</span> {t}</li>
          ))}
        </ol>
      </div>
      <h3 className="mb-2 mt-5 text-sm font-extrabold">Or start from an idea</h3>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {QUICK_STARTS.map((q) => (
          <button key={q.title} onClick={() => onStart(q.patch)} className="card p-3.5 text-left transition-shadow hover:shadow-md">
            <div className="font-bold">{q.title}</div>
            <div className="text-xs text-mute">{q.sub}</div>
            <div className="mt-2 text-xs font-semibold text-accent">Plan this →</div>
          </button>
        ))}
      </div>
    </div>
  )
}

function Loading({ step }: { step: number }) {
  return (
    <div className="card px-6 py-12 text-center" role="status">
      <Loader2 size={30} className="mx-auto mb-3 animate-spin text-accent" />
      <div className="text-lg font-extrabold">Planning your ride…</div>
      <ul className="mx-auto mt-4 max-w-xs space-y-2 text-left text-sm">
        {STEPS.map((t, i) => (
          <li key={t} className={`flex items-center gap-2 ${i <= step ? 'text-ink' : 'text-mute/60'}`}>
            {i < step ? <Check size={15} className="text-good" /> : i === step ? <Loader2 size={15} className="animate-spin text-accent" /> : <span className="h-[15px] w-[15px] rounded-full border border-line" />} {t}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Decorative "planning" glyph for the hero: a route being connected node by node. */
function PlanningGlyph() {
  return (
    <svg aria-hidden className="pointer-events-none absolute bottom-6 right-6 hidden h-40 w-72 opacity-90 md:block" viewBox="0 0 280 160" fill="none">
      <path d="M12 130 C 60 120, 70 60, 120 70 S 190 130, 214 62 S 250 30, 268 26" stroke="#fff" strokeOpacity=".85" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 9" />
      {[[12, 130], [120, 70], [214, 62], [268, 26]].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="11" fill="#a56a2f" fillOpacity=".95" stroke="#fff" strokeWidth="2.5" />
          <circle cx={x} cy={y} r="17" stroke="#d9a566" strokeOpacity=".55"><animate attributeName="r" values="12;22;12" dur={`${3 + i * 0.4}s`} repeatCount="indefinite" /><animate attributeName="stroke-opacity" values=".7;0;.7" dur={`${3 + i * 0.4}s`} repeatCount="indefinite" /></circle>
        </g>
      ))}
    </svg>
  )
}

