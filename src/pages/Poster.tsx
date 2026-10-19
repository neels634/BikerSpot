import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Info, Loader2, Palette as PaletteIcon, Send, Share2, Star, X } from 'lucide-react'
import { Field, Modal, PageHeader } from '../components/ui'
import { Composer } from '../components/Composer'
import { PhotoButtons } from '../media/PhotoButtons'
import { prepareImage } from '../media/image'
import { bikeName } from '../data/bikes'
import { routeById, routes } from '../data/destinations'
import { loadLegShapes } from '../map/legShapes'
import type { LegShapes } from '../map/geometry'
import { libraryRouteById, libraryRoutes } from '../planner/library'
import { useMySavedPlans } from '../planner/store'
import { fmtMonth, fromCuratedRoute, fromLibraryRoute, fromMonth, fromRide, fromSavedPlan, monthsWithRides, posterFileName } from '../poster/data'
import { PALETTES, paletteById, withAccent } from '../poster/palettes'
import { DESIGN_LIST, PHOTO_DESIGNS, loadPosterFonts, renderPoster, type PosterImage } from '../poster/render'
import { canShareFiles, canvasToBlob, downloadPoster, isNative, sharePoster } from '../poster/share'
import type { DesignId, Format, PaletteId, PosterData, PosterOptions, ShowKey } from '../poster/types'
import { useStore } from '../store'

type Source = 'ride' | 'plan' | 'route' | 'month'
const SOURCES: { id: Source; label: string; title: string }[] = [{ id: 'ride', label: 'Ride', title: 'A completed ride' }, { id: 'plan', label: 'Plan', title: 'A plan saved in the AI Ride Planner' }, { id: 'route', label: 'Library', title: 'Any of the 1,000 library routes' }, { id: 'month', label: 'Month', title: 'All your rides in a month' }]
const FORMATS: { id: Format; label: string; hint: string }[] = [
  { id: 'story', label: 'Story 9:16', hint: '1080×1920' }, { id: 'portrait', label: 'Portrait 4:5', hint: '1080×1350' },
  { id: 'square', label: 'Square 1:1', hint: '1080×1080' }, { id: 'a4', label: 'Print A4', hint: '2480×3508' },
]
const SHOW: { id: ShowKey; label: string }[] = [
  { id: 'distance', label: 'Distance' }, { id: 'time', label: 'Ride time' }, { id: 'date', label: 'Date' }, { id: 'bike', label: 'Motorcycle' },
  { id: 'stops', label: 'Stops' }, { id: 'verification', label: 'Verification' }, { id: 'username', label: 'Username' }, { id: 'qr', label: 'QR to route' },
]
const MAX_PHOTOS = 3

/* Studio choices are remembered on this device only (not rider data). Older or partial saved values fall back to defaults. */
interface Prefs { design: DesignId; palette: PaletteId; accent: string; format: Format; show: Record<ShowKey, boolean> }
const PREFS_KEY = 'bikerspot-poster-v1'
const DEFAULT_PREFS: Prefs = { design: 'topo', palette: 'brand', accent: '', format: 'portrait', show: { distance: true, time: true, date: true, bike: true, stops: true, verification: true, username: false, qr: false } }
function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>
    return {
      design: DESIGN_LIST.some((d) => d.id === p.design) ? p.design! : DEFAULT_PREFS.design,
      palette: PALETTES.some((x) => x.id === p.palette) ? p.palette! : DEFAULT_PREFS.palette,
      accent: typeof p.accent === 'string' ? p.accent : '',
      format: FORMATS.some((f) => f.id === p.format) ? p.format! : DEFAULT_PREFS.format,
      show: { ...DEFAULT_PREFS.show, ...(p.show ?? {}) },
    }
  } catch {
    return DEFAULT_PREFS
  }
}

interface StudioPhoto extends PosterImage { id: string; url: string }
const loadImage = (url: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Couldn’t use that photo.')); i.src = url })

export default function PosterPage() {
  const s = useStore()
  const plans = useMySavedPlans()
  const [params] = useSearchParams()
  const completed = useMemo(() => s.rides.filter((r) => r.completed).sort((a, b) => b.date.localeCompare(a.date)), [s.rides])
  const months = useMemo(() => monthsWithRides(s.rides), [s.rides])

  // What the poster is about. URL parameters come from "Make poster" buttons elsewhere in the app.
  const [source, setSource] = useState<Source>(() => (params.get('plan') ? 'plan' : params.get('lib') || params.get('route') ? 'route' : params.get('month') ? 'month' : completed.length ? 'ride' : 'route'))
  const [rideId, setRideId] = useState(() => (params.get('ride') && completed.some((r) => r.id === params.get('ride')) ? params.get('ride')! : completed.find((r) => r.routeId)?.id ?? completed[0]?.id ?? ''))
  const [planId, setPlanId] = useState(() => params.get('plan') ?? plans[0]?.id ?? '')
  const [routeKey, setRouteKey] = useState(() => (params.get('lib') ? `lib:${params.get('lib')}` : params.get('route') ? `cur:${params.get('route')}` : `lib:${libraryRoutes()[0].id}`))
  const [routeQuery, setRouteQuery] = useState('')
  const [monthKey, setMonthKey] = useState(() => params.get('month') ?? (months[0] ? `${months[0][0]}-${String(months[0][1]).padStart(2, '0')}` : ''))

  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs)
  const setPrefs = (p: Partial<Prefs>) => setPrefsState((cur) => {
    const next = { ...cur, ...p }
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)) } catch { /* private mode: the choice just isn't remembered */ }
    return next
  })
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [photos, setPhotos] = useState<StudioPhoto[]>([])
  const [preparing, setPreparing] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<'share' | 'save' | 'post' | null>(null)
  const [postBlob, setPostBlob] = useState<Blob | null>(null)
  const [shapes, setShapes] = useState<LegShapes | null>(null)
  const [fontsReady, setFontsReady] = useState(false)
  const [thumbs, setThumbs] = useState<Partial<Record<DesignId, string>>>({})
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const photoUrls = useRef<string[]>([])
  photoUrls.current = photos.map((p) => p.url)
  useEffect(() => () => photoUrls.current.forEach((u) => URL.revokeObjectURL(u)), [])
  useEffect(() => { void loadLegShapes().then(setShapes); void loadPosterFonts().finally(() => setFontsReady(true)) }, [])

  const ride = completed.find((r) => r.id === rideId)
  const data: PosterData | null = useMemo(() => {
    if (source === 'ride') return ride ? fromRide(ride, shapes) : null
    if (source === 'plan') { const p = plans.find((x) => x.id === planId); return p ? fromSavedPlan(p, shapes) : null }
    if (source === 'month') { const [y, m] = monthKey.split('-').map(Number); return y && m ? fromMonth(s.rides, y, m, shapes) : null }
    const [kind, id] = routeKey.split(':')
    if (kind === 'cur') { const r = routeById(id); return r ? fromCuratedRoute(r, shapes) : null }
    const r = libraryRouteById(id)
    return r ? fromLibraryRoute(r, shapes) : null
  }, [source, ride, plans, planId, monthKey, routeKey, s.rides, shapes])

  // The rider's bike for the "My bike" design: the ride's bike from their garage, else the bike they own.
  const bike = useMemo(() => {
    const g = s.garage.find((x) => x.bikeId === ride?.bikeId) ?? s.garage.find((x) => x.status === 'owned')
    if (!g) return undefined
    const model = [bikeName(g.bikeId), g.year].filter(Boolean).join(' · ')
    return { title: g.nickname || bikeName(g.bikeId) || 'My motorcycle', model: g.nickname ? model : g.year ? String(g.year) : undefined }
  }, [s.garage, ride?.bikeId])

  const siteUrl = isNative() ? String(import.meta.env.VITE_SITE_URL ?? '').replace(/\/$/, '') : location.origin
  const qrUrl = data?.path && siteUrl ? `${siteUrl}${data.path}` : undefined
  const options = (design: DesignId): PosterOptions => ({
    design, palette: withAccent(paletteById(prefs.palette), prefs.accent || undefined), format: prefs.format,
    title, caption, show: prefs.show, username: s.session ?? undefined, qrUrl, bike,
  })
  const images: PosterImage[] = photos

  // Main preview (1080 px wide; Save/Share render at full export size).
  useEffect(() => {
    if (!fontsReady || !data || !canvasRef.current) return
    const id = requestAnimationFrame(() => canvasRef.current && renderPoster(canvasRef.current, data, options(prefs.design), images, 1080))
    return () => cancelAnimationFrame(id)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  // Live thumbnails of every design with the rider's data, colours and photos (debounced while typing).
  const thumbKey = JSON.stringify([data?.title, data?.distance, data?.lines.length, data?.source, prefs.palette, prefs.accent, prefs.format, prefs.show, title, caption, photos.map((p) => p.id), fontsReady, Boolean(shapes)])
  useEffect(() => {
    if (!fontsReady || !data) return
    const t = setTimeout(() => {
      const c = document.createElement('canvas')
      const next: Partial<Record<DesignId, string>> = {}
      for (const d of DESIGN_LIST) { renderPoster(c, data, options(d.id), images, 240); next[d.id] = c.toDataURL('image/jpeg', 0.82) }
      setThumbs(next)
    }, 250)
    return () => clearTimeout(t)
  }, [thumbKey]) // eslint-disable-line react-hooks/exhaustive-deps

  async function addPhotos(blobs: Blob[]) {
    setErr('')
    setPreparing(true)
    try {
      const room = MAX_PHOTOS - photos.length
      const ready: StudioPhoto[] = []
      for (const b of blobs.slice(0, room)) {
        const jpeg = await prepareImage(b) // upright, resized, location data removed
        const url = URL.createObjectURL(jpeg)
        const img = await loadImage(url)
        ready.push({ id: crypto.randomUUID(), url, img, w: img.naturalWidth, h: img.naturalHeight })
      }
      if (blobs.length > room) setErr(`A poster can use up to ${MAX_PHOTOS} photos.`)
      setPhotos((cur) => [...cur, ...ready].slice(0, MAX_PHOTOS))
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Couldn’t use that photo.')
    } finally {
      setPreparing(false)
    }
  }
  async function addFromProfile(src: string) {
    try {
      const res = await fetch(src)
      if (!res.ok) throw new Error()
      await addPhotos([await res.blob()])
    } catch {
      setErr('That photo’s link has expired. Reload the page and try again.')
    }
  }
  const removePhoto = (id: string) => setPhotos((cur) => cur.filter((p) => { if (p.id === id) URL.revokeObjectURL(p.url); return p.id !== id }))
  const makeMain = (id: string) => setPhotos((cur) => [...cur.filter((p) => p.id === id), ...cur.filter((p) => p.id !== id)])
  const myPhotos = useMemo(() => [
    ...s.garage.flatMap((g) => (g.photos ?? []).filter((p) => p.src).map((p) => ({ key: p.path, src: p.src!, label: `${g.nickname || bikeName(g.bikeId) || 'Bike'} photo` }))),
    ...s.profile.photos.filter((p) => p.src).map((p) => ({ key: p.id, src: p.src, label: p.caption || 'Ride photo' })),
  ].slice(0, 12), [s.garage, s.profile.photos])

  async function exportBlob() {
    if (!data) throw new Error('Choose what the poster is about first.')
    const c = document.createElement('canvas')
    renderPoster(c, data, options(prefs.design), images)
    return canvasToBlob(c)
  }
  const fileName = posterFileName(title.trim() || data?.title || 'poster', prefs.format)
  async function run(kind: 'share' | 'save' | 'post', fn: () => Promise<void>) {
    setBusy(kind)
    setErr('')
    try { await fn() } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong. Try again.') } finally { setBusy(null) }
  }
  const share = () => run('share', async () => { if (await sharePoster(await exportBlob(), fileName, title.trim() || data?.title || 'BikerSpot poster')) s.say('Poster shared') })
  const save = () => run('save', async () => { downloadPoster(await exportBlob(), fileName); s.say('Poster saved') })
  const post = () => run('post', async () => { setPostBlob(await exportBlob()) })
  const shareable = canShareFiles()

  const libMatches = useMemo(() => {
    const q = routeQuery.trim().toLowerCase()
    const list = libraryRoutes().filter((r) => !q || r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q))
    return list.slice(0, 80)
  }, [routeQuery])
  const curMatches = routes.filter((r) => !routeQuery.trim() || r.name.toLowerCase().includes(routeQuery.trim().toLowerCase()))
  const showAvailable = (k: ShowKey) => {
    if (!data) return false
    if (k === 'date') return Boolean(data.date)
    if (k === 'bike') return Boolean(data.bike)
    if (k === 'verification') return Boolean(data.verification)
    if (k === 'username') return Boolean(s.session)
    if (k === 'qr') return Boolean(qrUrl)
    if (k === 'time') return Boolean(data.time)
    if (k === 'stops') return data.source !== 'month'
    return true
  }
  const others = DESIGN_LIST.filter((d) => d.id !== prefs.design).slice(0, 3)
  const empty = source === 'ride'
    ? completed.length ? 'This ride has no linked route, so there is no map to draw. Pick a ride logged on a route, or choose another source.' : 'Log a completed ride first, or make a poster from a planned route or the route library.'
    : source === 'plan' ? 'Save a plan in the AI Ride Planner first, then come back here.'
      : source === 'month' ? 'No completed rides logged yet.' : 'Choose a route.'

  return (
    <div>
      <PageHeader title="Poster studio" sub="Turn a ride, a planned route or your month into a shareable poster." />
      <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className="card order-2 space-y-5 p-4 lg:order-1 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
          <section aria-label="Make a poster from">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-mute">Make a poster from</div>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-surface-2 p-1" role="group" aria-label="Poster source">
              {SOURCES.map((x) => <button key={x.id} className={`btn !rounded-lg !px-1 !py-2 text-xs leading-tight ${source === x.id ? 'btn-primary' : ''}`} onClick={() => setSource(x.id)} aria-pressed={source === x.id} title={x.title}>{x.label}</button>)}
            </div>
            <div className="mt-2.5">
              {source === 'ride' && (
                <select className="input" aria-label="Ride" value={rideId} onChange={(e) => setRideId(e.target.value)}>
                  {completed.length === 0 && <option value="">No completed rides yet</option>}
                  {completed.map((r) => <option key={r.id} value={r.id}>{r.title} · {r.km} km{r.routeId ? '' : ' (no route)'}</option>)}
                </select>
              )}
              {source === 'plan' && (
                <select className="input" aria-label="Saved plan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
                  {plans.length === 0 && <option value="">No saved plans yet</option>}
                  {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              )}
              {source === 'route' && (
                <div className="space-y-2">
                  <input className="input" type="search" placeholder="Search 1,000 routes (e.g. Lonavala)" aria-label="Search routes" value={routeQuery} onChange={(e) => setRouteQuery(e.target.value)} />
                  <select className="input" aria-label="Route" value={routeKey} onChange={(e) => setRouteKey(e.target.value)}>
                    {!libMatches.some((r) => `lib:${r.id}` === routeKey) && !curMatches.some((r) => `cur:${r.id}` === routeKey) && <option value={routeKey}>Current route</option>}
                    <optgroup label="Route library (road distances)">{libMatches.map((r) => <option key={r.id} value={`lib:${r.id}`}>{r.name} · {Math.round(r.km)} km</option>)}</optgroup>
                    {curMatches.length > 0 && <optgroup label="Sample routes (estimates)">{curMatches.map((r) => <option key={r.id} value={`cur:${r.id}`}>{r.name} · ≈{r.km} km</option>)}</optgroup>}
                  </select>
                </div>
              )}
              {source === 'month' && (
                <select className="input" aria-label="Month" value={monthKey} onChange={(e) => setMonthKey(e.target.value)}>
                  {months.length === 0 && <option value="">No completed rides yet</option>}
                  {months.map(([y, m]) => { const k = `${y}-${String(m).padStart(2, '0')}`; return <option key={k} value={k}>{fmtMonth(y, m)}</option> })}
                </select>
              )}
            </div>
          </section>

          <section aria-label="Design">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-mute">Design <span className="normal-case tracking-normal">· {DESIGN_LIST.length} looks</span></div>
            <div className="grid grid-cols-4 gap-2">
              {DESIGN_LIST.map((d) => (
                <button key={d.id} onClick={() => setPrefs({ design: d.id })} aria-pressed={prefs.design === d.id} aria-label={`${d.name} design`}
                  className={`relative aspect-[4/5] overflow-hidden rounded-lg border-2 bg-surface-2 ${prefs.design === d.id ? 'border-accent ring-2 ring-accent/30' : 'border-transparent'}`}>
                  {thumbs[d.id] ? <img src={thumbs[d.id]} alt="" className="h-full w-full object-cover" /> : <span className="skeleton block h-full w-full" />}
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1 pb-1 pt-4 text-left text-[10px] font-bold leading-tight text-white">{d.name}</span>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Colour theme">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-mute">Colour theme</div>
            <div className="flex flex-wrap items-center gap-2.5">
              {PALETTES.map((p) => (
                <button key={p.id} onClick={() => setPrefs({ palette: p.id, accent: '' })} aria-pressed={prefs.palette === p.id && !prefs.accent} aria-label={p.name} title={p.name}
                  className={`h-9 w-9 rounded-full border-[3px] border-surface shadow-[0_0_0_1px_var(--color-line)] ${prefs.palette === p.id && !prefs.accent ? '!shadow-[0_0_0_3px_var(--color-accent)]' : ''}`}
                  style={{ background: `linear-gradient(135deg, ${p.bg} 55%, ${p.line} 55%)` }} />
              ))}
              <label className={`relative grid h-9 w-9 cursor-pointer place-items-center rounded-full border-[3px] border-surface ${prefs.accent ? 'shadow-[0_0_0_3px_var(--color-accent)]' : 'shadow-[0_0_0_1px_var(--color-line)]'}`} title="Custom accent colour"
                style={{ background: prefs.accent || 'conic-gradient(#f43f5e, #f59e0b, #84cc16, #06b6d4, #6366f1, #d946ef, #f43f5e)' }}>
                <PaletteIcon size={14} className="text-white drop-shadow" />
                <input type="color" className="absolute inset-0 cursor-pointer opacity-0" aria-label="Custom accent colour" value={prefs.accent || '#c08a52'} onChange={(e) => setPrefs({ accent: e.target.value })} />
              </label>
            </div>
          </section>

          <section aria-label="Photos">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-mute">Photos <span className="normal-case tracking-normal">· up to {MAX_PHOTOS}{PHOTO_DESIGNS.includes(prefs.design) ? '' : ' (used by photo designs)'}</span></div>
            {photos.length > 0 && (
              <ul className="mb-2 flex gap-2" aria-label="Poster photos">
                {photos.map((p, i) => (
                  <li key={p.id} className="relative">
                    <button onClick={() => makeMain(p.id)} aria-label={i === 0 ? 'Main photo' : `Make photo ${i + 1} the main photo`} className={`block h-16 w-16 overflow-hidden rounded-lg border-2 ${i === 0 ? 'border-accent' : 'border-line'}`}>
                      <img src={p.url} alt="" className="h-full w-full object-cover" />
                    </button>
                    {i === 0 && <span className="absolute bottom-1 left-1 rounded bg-accent px-1 text-[9px] font-bold text-white"><Star size={8} className="-mt-px inline" /> Main</span>}
                    <button onClick={() => removePhoto(p.id)} aria-label={`Remove photo ${i + 1}`} className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink text-bg shadow"><X size={13} /></button>
                  </li>
                ))}
                {preparing && <li className="grid h-16 w-16 place-items-center rounded-lg border border-dashed border-line" role="status" aria-label="Preparing photo"><Loader2 size={16} className="animate-spin text-mute" /></li>}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <PhotoButtons max={MAX_PHOTOS - photos.length} disabled={preparing} onPicked={(b) => void addPhotos(b)} onError={setErr} cameraLabel="Camera" galleryLabel="Gallery" />
            </div>
            {myPhotos.length > 0 && photos.length < MAX_PHOTOS && (
              <div className="mt-2.5">
                <div className="mb-1.5 text-xs text-mute">From your garage and ride photos</div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {myPhotos.map((p) => (
                    <button key={p.key} onClick={() => void addFromProfile(p.src)} disabled={preparing} aria-label={`Add ${p.label}`} className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line">
                      <img src={p.src} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="mt-1.5 text-xs text-mute">Photos stay on your device; location and camera details are removed.</p>
          </section>

          <section aria-label="Text" className="space-y-2">
            <Field label="Title"><input className="input" value={title} maxLength={48} placeholder={data?.title ?? ''} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Tagline (optional)"><input className="input" value={caption} maxLength={40} placeholder="e.g. Into the clouds" onChange={(e) => setCaption(e.target.value)} /></Field>
          </section>

          <section aria-label="Show">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-mute">Show</div>
            <div className="flex flex-wrap gap-1.5">
              {SHOW.map((x) => {
                const ok = showAvailable(x.id)
                return <button key={x.id} className="chip disabled:cursor-not-allowed disabled:opacity-40" aria-pressed={ok && prefs.show[x.id]} disabled={!ok} title={!ok && x.id === 'qr' ? 'Needs a route with a public link' : undefined} onClick={() => setPrefs({ show: { ...prefs.show, [x.id]: !prefs.show[x.id] } })}>{x.label}</button>
              })}
            </div>
          </section>

          <section aria-label="Size">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-mute">Size</div>
            <div className="grid grid-cols-2 gap-1.5">
              {FORMATS.map((f) => <button key={f.id} className="chip !flex-col !items-start !gap-0 !rounded-xl !py-2" aria-pressed={prefs.format === f.id} onClick={() => setPrefs({ format: f.id })}>{f.label}<span className="text-[10px] opacity-70">{f.hint}</span></button>)}
            </div>
          </section>

          <section aria-label="Share">
            <div className="grid grid-cols-3 gap-2">
              {shareable && <button className="btn btn-primary !px-2" onClick={() => void share()} disabled={!data || busy !== null}>{busy === 'share' ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />} Share</button>}
              {!isNative() && <button className={`btn !px-2 ${shareable ? 'btn-ghost' : 'btn-primary'}`} onClick={() => void save()} disabled={!data || busy !== null}>{busy === 'save' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Save</button>}
              <button className="btn btn-ghost !px-2 text-sm leading-tight" onClick={() => void post()} disabled={!data || busy !== null || !s.session}>{busy === 'post' ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Post</button>
            </div>
            {isNative() && <p className="mt-1.5 text-xs text-mute">Share opens your phone’s share sheet, where you can also save the image.</p>}
            {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
          </section>
        </div>

        <div className="order-1 min-w-0 lg:order-2">
          {!data ? (
            <div className="card grid place-items-center p-12 text-center text-sm text-mute">{empty}</div>
          ) : (
            <div className="card p-4 sm:p-6">
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_200px]">
                <div className="grid place-items-center">
                  <canvas ref={canvasRef} className="h-auto max-h-[78vh] w-auto max-w-full rounded-xl shadow-2xl" aria-label={`Poster preview: ${title.trim() || data.title}`} />
                </div>
                <div className="hidden xl:block">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-mute">Same poster, other looks</div>
                  <div className="space-y-2.5">
                    {others.map((d) => (
                      <button key={d.id} onClick={() => setPrefs({ design: d.id })} className="block w-full overflow-hidden rounded-lg border border-line" aria-label={`Switch to ${d.name}`}>
                        {thumbs[d.id] ? <img src={thumbs[d.id]} alt="" className="w-full" /> : <span className="skeleton block aspect-[4/5] w-full" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
          <p className="mt-3 flex items-start gap-2 text-xs text-mute"><Info size={14} className="mt-0.5 shrink-0" /> Real road lines where the road has been checked; dotted lines are straight-line legs. Times are engine time with no traffic, sample routes are estimates, ≈ marks approximate pins, and hand-logged rides stay “Manual · unverified”. Missing data is left out, never invented. Contour patterns are decoration, not terrain.</p>
        </div>
      </div>
      {postBlob && (
        <Modal title="Post to Community" onClose={() => setPostBlob(null)}>
          <Composer onDone={() => { setPostBlob(null); s.say('Poster posted') }} initialPhotos={[postBlob]} initialKind={data?.source === 'ride' || data?.source === 'month' ? 'ride' : 'text'}
            initialText={data ? [title.trim() || data.title, data.distance].filter(Boolean).join(' · ') : ''} />
        </Modal>
      )}
    </div>
  )
}
