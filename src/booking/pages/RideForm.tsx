import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ImagePlus, Plus, Trash2, X } from 'lucide-react'
import { PHOTO_CREDITS } from '../../data/photos'
import { useStore } from '../../store'
import { CATEGORIES } from '../data.ts'
import { EXPERIENCE, daysUntil } from '../service.ts'
import { useBookingStore, useMyOrganizer } from '../store.ts'
import type { Addon, CategoryId, DayPlan, Difficulty, ExperienceId, Ride } from '../types.ts'
import { BookPage, Loading } from '../ui.tsx'

const uid = () => Math.random().toString(36).slice(2, 8)
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const LIBRARY = PHOTO_CREDITS.map((c) => c.file).filter((f) => f.startsWith('dest/') || f === 'hero-explore.jpg').map((f) => `/images/${f}`)

interface DayRow { title: string; from: string; to: string; km: string; departure: string; stops: string; overnight: string }
const emptyDay = (): DayRow => ({ title: '', from: '', to: '', km: '', departure: '07:00', stops: '', overnight: '' })

export default function RideFormPage() {
  const { id } = useParams()
  const userId = useStore((s) => s.userId)
  const org = useMyOrganizer()
  const status = useBookingStore((s) => s.status)
  const existing = useBookingStore((s) => s.rides.find((r) => r.id === id))
  if (status !== 'ready') return <BookPage title={id ? 'Edit ride' : 'Create a ride'} back={{ to: '/book-rides/organizer', label: 'Organizer' }}><Loading>{null}</Loading></BookPage>
  if (!org) return <BookPage title="Create a ride" back={{ to: '/book-rides/organizer', label: 'Organizer' }}><div className="card p-10 text-center text-sm text-mute">Create an organizer profile first. <Link to="/book-rides/organizer" className="font-semibold text-accent hover:underline">Go to organizer dashboard</Link></div></BookPage>
  if (id && (!existing || existing.ownerId !== userId)) return <BookPage title="Ride not found" back={{ to: '/book-rides/organizer', label: 'Organizer' }}><div className="card p-10 text-center text-sm text-mute">You can only edit rides you created.</div></BookPage>
  return <Form key={existing?.id ?? 'new'} existing={existing} />
}

function Form({ existing }: { existing?: Ride }) {
  const nav = useNavigate()
  const save = useBookingStore((s) => s.saveRide)
  const fileRef = useRef<HTMLInputElement>(null)
  const e = existing
  const [title, setTitle] = useState(e?.title ?? '')
  const [destination, setDestination] = useState(e?.destination ?? '')
  const [from, setFrom] = useState(e?.from ?? '')
  const [stops, setStops] = useState(e?.stops.map((s) => s.name).join(', ') ?? '')
  const [cats, setCats] = useState<CategoryId[]>(e?.categories ?? [])
  const [km, setKm] = useState(String(e?.km ?? ''))
  const [days, setDays] = useState(String(e?.days ?? 2))
  const [difficulty, setDifficulty] = useState<Difficulty>(e?.difficulty ?? 'Moderate')
  const [price, setPrice] = useState(String(e?.basePrice ?? ''))
  const [maxPer, setMaxPer] = useState(String(e?.maxPerBooking ?? 4))
  const [minExp, setMinExp] = useState<ExperienceId>(e?.minExperience ?? 'lt1')
  const [solo, setSolo] = useState(e?.soloFriendly ?? true)
  const [group, setGroup] = useState(e?.groupBookings ?? true)
  const [description, setDescription] = useState(e?.description ?? '')
  const [expNote, setExpNote] = useState(e?.experienceNote ?? '')
  const [bikeTypes, setBikeTypes] = useState(e?.bikeTypes ?? '')
  const [roads, setRoads] = useState(e?.roads ?? '')
  const [season, setSeason] = useState(e?.season ?? '')
  const [inc, setInc] = useState(e?.inclusions.join('\n') ?? '')
  const [exc, setExc] = useState(e?.exclusions.join('\n') ?? '')
  const [gear, setGear] = useState(e?.gear.join('\n') ?? 'ISI/DOT-certified full-face helmet\nRiding jacket with armour\nRiding gloves\nClosed riding shoes')
  const [safety, setSafety] = useState(e?.safety.join('\n') ?? 'A briefing is held before every departure; attendance is mandatory.\nRiders follow the lead and sweep riders.\nNo riding under the influence of alcohol or other substances.')
  const [itin, setItin] = useState<DayRow[]>(e?.itinerary.map((d) => ({ title: d.title, from: d.from, to: d.to, km: String(d.km), departure: d.departure, stops: d.stops.join(', '), overnight: d.overnight ?? '' })) ?? [emptyDay()])
  const [addons, setAddons] = useState<{ id: string; name: string; price: string; unit: Addon['unit'] }[]>(e?.addons.map((a) => ({ id: a.id, name: a.name, price: String(a.price), unit: a.unit })) ?? [])
  const [deps, setDeps] = useState<{ id: string; date: string; seats: string }[]>(e?.departures.map((d) => ({ id: d.id, date: d.date, seats: String(d.seatsTotal) })) ?? [{ id: `d-${uid()}`, date: '', seats: '10' }])
  const [fullDays, setFullDays] = useState(String(e?.policy.fullRefundDays ?? 7))
  const [partDays, setPartDays] = useState(String(e?.policy.partialDays ?? 3))
  const [partPct, setPartPct] = useState(String(e?.policy.partialPct ?? 50))
  const [images, setImages] = useState<string[]>(e?.images ?? [])
  const [errs, setErrs] = useState<string[]>([])
  const [imgErr, setImgErr] = useState('')
  const [saving, setSaving] = useState(false)

  const upload = (f?: File) => {
    if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setImgErr('Use a JPEG, PNG or WebP image.')
    if (f.size > 8 * 1024 * 1024) return setImgErr('Image is larger than 8 MB.')
    if (images.length >= 4) return setImgErr('You can add up to 4 images.')
    setImgErr('')
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = img.width * k
      c.height = img.height * k
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height) // re-encoding also strips EXIF
      setImages((xs) => [...xs, c.toDataURL('image/jpeg', 0.8)])
      URL.revokeObjectURL(img.src)
    }
    img.src = URL.createObjectURL(f)
  }

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    const problems: string[] = []
    const num = (s: string) => Number(s)
    if (title.trim().length < 5) problems.push('Give the ride a title (5+ characters).')
    if (!destination.trim() || !from.trim()) problems.push('Destination and starting city are required.')
    const stopNames = stops.split(',').map((s) => s.trim()).filter(Boolean)
    if (stopNames.length < 2) problems.push('List at least two stops, separated by commas (start … destination).')
    if (!cats.length) problems.push('Pick at least one ride category.')
    if (!(num(km) > 0)) problems.push('Total distance must be greater than 0.')
    if (!(num(days) >= 1 && num(days) <= 30)) problems.push('Duration must be 1–30 days.')
    if (!(num(price) >= 500)) problems.push('Price per rider must be at least ₹500.')
    if (description.trim().length < 30) problems.push('Describe the ride in at least 30 characters.')
    if (!lines(inc).length) problems.push('List at least one inclusion.')
    if (!itin.length || itin.some((d) => !d.title.trim())) problems.push('Every itinerary day needs a title.')
    if (!deps.length) problems.push('Add at least one departure.')
    deps.forEach((d, i) => {
      if (!d.date) problems.push(`Departure ${i + 1}: choose a date.`)
      else if (daysUntil(d.date, Date.now()) < 1) problems.push(`Departure ${i + 1}: the date must be in the future.`)
      if (!(num(d.seats) >= 1 && num(d.seats) <= 60)) problems.push(`Departure ${i + 1}: capacity must be 1–60.`)
    })
    if (new Set(deps.map((d) => d.date)).size !== deps.length) problems.push('Two departures cannot share the same date.')
    if (!(num(fullDays) > num(partDays) && num(partDays) >= 0)) problems.push('Cancellation: full-refund days must be greater than partial-refund days.')
    if (problems.length) return setErrs(problems)

    const itinerary: DayPlan[] = itin.map((d, i) => ({ day: i + 1, title: d.title.trim(), from: d.from.trim() || from.trim(), to: d.to.trim() || destination.trim(), km: num(d.km) || 0, departure: d.departure || '07:00', stops: d.stops.split(',').map((s) => s.trim()).filter(Boolean), overnight: d.overnight.trim() || undefined }))
    const ride: Ride = {
      id: e?.id ?? '', // a new ride gets its id from the backend
      title: title.trim(), destination: destination.trim(), from: from.trim(), stops: stopNames.map((name) => ({ name })), categories: cats, km: num(km), days: num(days), difficulty,
      basePrice: Math.round(num(price)), organizerId: e?.organizerId ?? '', ownerId: e?.ownerId ?? '', soloFriendly: solo, groupBookings: group, maxPerBooking: Math.min(6, Math.max(1, num(maxPer) || 1)), minExperience: minExp,
      description: description.trim(), experienceNote: expNote.trim() || 'See the ride description.', bikeTypes: bikeTypes.trim() || 'Any road-legal motorcycle', roads: roads.trim() || 'Not specified', season: season.trim() || 'Not specified',
      inclusions: lines(inc), exclusions: lines(exc), gear: lines(gear), safety: lines(safety), itinerary,
      addons: addons.filter((a) => a.name.trim() && num(a.price) > 0).map((a) => ({ id: a.id, name: a.name.trim(), description: a.unit === 'rider' ? 'Per rider' : 'Per booking', price: Math.round(num(a.price)), unit: a.unit })),
      policy: { fullRefundDays: num(fullDays), partialDays: num(partDays), partialPct: Math.min(100, Math.max(0, num(partPct))) },
      images, departures: deps.map((d) => ({ id: d.id, date: d.date, seatsTotal: num(d.seats), booked: e?.departures.find((x) => x.id === d.id)?.booked ?? 0 })),
      status: 'active',
    }
    setSaving(true)
    const r = await save(ride)
    setSaving(false)
    if (!r.ok) return setErrs([r.error])
    nav('/book-rides/organizer')
  }

  const toggleCat = (c: CategoryId) => setCats((xs) => (xs.includes(c) ? xs.filter((x) => x !== c) : [...xs, c]))
  return (
    <BookPage title={e ? 'Edit ride' : 'Create a ride'} sub="Fields marked * are required" back={{ to: '/book-rides/organizer', label: 'Organizer dashboard' }}>
      <form className="space-y-5" onSubmit={submit} noValidate>
        {errs.length > 0 && <div role="alert" className="rounded-xl border border-bad/30 bg-bad/10 p-3 text-sm text-bad"><strong>Please fix:</strong><ul className="mt-1 list-inside list-disc">{errs.map((x) => <li key={x}>{x}</li>)}</ul></div>}

        <Sec title="Basics">
          <div className="grid gap-3 sm:grid-cols-2">
            <Fl label="Ride title *"><input className="input" value={title} onChange={(ev) => setTitle(ev.target.value)} maxLength={80} /></Fl>
            <Fl label="Destination *"><input className="input" value={destination} onChange={(ev) => setDestination(ev.target.value)} /></Fl>
            <Fl label="Starting city *"><input className="input" value={from} onChange={(ev) => setFrom(ev.target.value)} /></Fl>
            <Fl label="Stops, in order * (comma separated)"><input className="input" placeholder="Pune, Kolhapur, Goa" value={stops} onChange={(ev) => setStops(ev.target.value)} /></Fl>
            <Fl label="Total distance (km) *"><input type="number" min={1} className="input" value={km} onChange={(ev) => setKm(ev.target.value)} /></Fl>
            <Fl label="Duration (days) *"><input type="number" min={1} max={30} className="input" value={days} onChange={(ev) => setDays(ev.target.value)} /></Fl>
            <Fl label="Difficulty"><select className="input" value={difficulty} onChange={(ev) => setDifficulty(ev.target.value as Difficulty)}><option>Easy</option><option>Moderate</option><option>Challenging</option></select></Fl>
            <Fl label="Price per rider (₹) *"><input type="number" min={500} className="input" value={price} onChange={(ev) => setPrice(ev.target.value)} /></Fl>
            <Fl label="Minimum riding experience"><select className="input" value={minExp} onChange={(ev) => setMinExp(ev.target.value as ExperienceId)}>{EXPERIENCE.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Fl>
            <Fl label="Max riders per booking (1–6)"><input type="number" min={1} max={6} className="input" value={maxPer} onChange={(ev) => setMaxPer(ev.target.value)} /></Fl>
          </div>
          <div className="mt-3"><div className="mb-1.5 text-xs font-semibold text-mute">Categories *</div><div className="flex flex-wrap gap-1.5">{CATEGORIES.map((c) => <button type="button" key={c.id} className="chip" aria-pressed={cats.includes(c.id)} onClick={() => toggleCat(c.id)}>{c.label}</button>)}</div></div>
          <div className="mt-3 flex flex-wrap gap-5 text-sm"><label className="flex items-center gap-2"><input type="checkbox" className="accent-[#b2814f]" checked={solo} onChange={(ev) => setSolo(ev.target.checked)} /> Solo riders welcome</label><label className="flex items-center gap-2"><input type="checkbox" className="accent-[#b2814f]" checked={group} onChange={(ev) => setGroup(ev.target.checked)} /> Group bookings welcome</label></div>
        </Sec>

        <Sec title="Description">
          <Fl label="About this ride *"><textarea className="input" rows={4} value={description} onChange={(ev) => setDescription(ev.target.value)} /></Fl>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Fl label="Experience note"><input className="input" value={expNote} onChange={(ev) => setExpNote(ev.target.value)} /></Fl>
            <Fl label="Recommended motorcycle"><input className="input" value={bikeTypes} onChange={(ev) => setBikeTypes(ev.target.value)} /></Fl>
            <Fl label="Road conditions"><input className="input" value={roads} onChange={(ev) => setRoads(ev.target.value)} /></Fl>
            <Fl label="Typical season"><input className="input" value={season} onChange={(ev) => setSeason(ev.target.value)} /></Fl>
          </div>
        </Sec>

        <Sec title="Images">
          <div className="flex flex-wrap gap-2">
            {images.map((src, i) => (
              <div key={i} className="relative h-20 w-28 overflow-hidden rounded-lg border border-line"><img src={src} alt={`Ride image ${i + 1}`} className="h-full w-full object-cover" />
                <button type="button" aria-label={`Remove image ${i + 1}`} className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white" onClick={() => setImages(images.filter((_, k) => k !== i))}><X size={11} /></button></div>
            ))}
            {images.length < 4 && <button type="button" className="grid h-20 w-28 place-items-center rounded-lg border border-dashed border-line text-xs text-mute hover:bg-surface-2" onClick={() => fileRef.current?.click()}><span className="grid place-items-center gap-1"><ImagePlus size={18} /> Upload</span></button>}
            <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(ev) => { upload(ev.target.files?.[0]); ev.target.value = '' }} />
          </div>
          {imgErr && <p role="alert" className="mt-1 text-xs text-bad">{imgErr}</p>}
          <div className="mt-3 text-xs font-semibold text-mute">Or pick from the BikerSpot photo library</div>
          <div className="no-scrollbar mt-1.5 flex gap-2 overflow-x-auto pb-1">{LIBRARY.map((src) => <button type="button" key={src} disabled={images.includes(src) || images.length >= 4} onClick={() => setImages([...images, src])} className="h-14 w-20 shrink-0 overflow-hidden rounded-md border border-line disabled:opacity-40" aria-label="Add library photo"><img src={src} alt="" className="h-full w-full object-cover" loading="lazy" /></button>)}</div>
          <p className="mt-1 text-[11px] text-mute">Uploaded images are resized to 900 px in your browser before saving.</p>
        </Sec>

        <Sec title="Departures and seats">
          <div className="space-y-2">
            {deps.map((d, i) => (
              <div key={d.id} className="flex flex-wrap items-end gap-3">
                <Fl label={`Departure ${i + 1} date`}><input type="date" className="input" value={d.date} onChange={(ev) => setDeps(deps.map((x) => (x.id === d.id ? { ...x, date: ev.target.value } : x)))} /></Fl>
                <Fl label="Seat capacity"><input type="number" min={1} max={60} className="input !w-28" value={d.seats} onChange={(ev) => setDeps(deps.map((x) => (x.id === d.id ? { ...x, seats: ev.target.value } : x)))} /></Fl>
                <button type="button" className="btn btn-ghost !py-2" aria-label={`Remove departure ${i + 1}`} disabled={deps.length === 1} onClick={() => setDeps(deps.filter((x) => x.id !== d.id))}><Trash2 size={14} /></button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost !py-1.5" onClick={() => setDeps([...deps, { id: `d-${uid()}`, date: '', seats: '10' }])}><Plus size={14} /> Add departure</button>
          </div>
        </Sec>

        <Sec title="Day-by-day itinerary *">
          <div className="space-y-3">
            {itin.map((d, i) => (
              <div key={i} className="rounded-xl border border-line bg-surface p-3">
                <div className="mb-2 flex items-center justify-between"><strong className="text-sm">Day {i + 1}</strong><button type="button" className="text-xs text-mute hover:text-bad disabled:opacity-40" disabled={itin.length === 1} onClick={() => setItin(itin.filter((_, k) => k !== i))}>Remove</button></div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Fl label="Title *"><input className="input" value={d.title} onChange={(ev) => setItin(itin.map((x, k) => (k === i ? { ...x, title: ev.target.value } : x)))} /></Fl>
                  <Fl label="From"><input className="input" value={d.from} onChange={(ev) => setItin(itin.map((x, k) => (k === i ? { ...x, from: ev.target.value } : x)))} /></Fl>
                  <Fl label="To"><input className="input" value={d.to} onChange={(ev) => setItin(itin.map((x, k) => (k === i ? { ...x, to: ev.target.value } : x)))} /></Fl>
                  <Fl label="Distance (km)"><input type="number" min={0} className="input" value={d.km} onChange={(ev) => setItin(itin.map((x, k) => (k === i ? { ...x, km: ev.target.value } : x)))} /></Fl>
                  <Fl label="Departure time"><input type="time" className="input" value={d.departure} onChange={(ev) => setItin(itin.map((x, k) => (k === i ? { ...x, departure: ev.target.value } : x)))} /></Fl>
                  <Fl label="Overnight stay"><input className="input" value={d.overnight} onChange={(ev) => setItin(itin.map((x, k) => (k === i ? { ...x, overnight: ev.target.value } : x)))} /></Fl>
                </div>
                <div className="mt-2"><Fl label="Planned stops (comma separated)"><input className="input" value={d.stops} onChange={(ev) => setItin(itin.map((x, k) => (k === i ? { ...x, stops: ev.target.value } : x)))} /></Fl></div>
              </div>
            ))}
            <button type="button" className="btn btn-ghost !py-1.5" onClick={() => setItin([...itin, emptyDay()])}><Plus size={14} /> Add day</button>
          </div>
        </Sec>

        <Sec title="Inclusions, exclusions, gear and safety (one per line)">
          <div className="grid gap-3 md:grid-cols-2">
            <Fl label="Included *"><textarea className="input" rows={4} value={inc} onChange={(ev) => setInc(ev.target.value)} /></Fl>
            <Fl label="Not included"><textarea className="input" rows={4} value={exc} onChange={(ev) => setExc(ev.target.value)} /></Fl>
            <Fl label="Required gear"><textarea className="input" rows={4} value={gear} onChange={(ev) => setGear(ev.target.value)} /></Fl>
            <Fl label="Safety information"><textarea className="input" rows={4} value={safety} onChange={(ev) => setSafety(ev.target.value)} /></Fl>
          </div>
        </Sec>

        <Sec title="Add-ons (optional)">
          <div className="space-y-2">
            {addons.map((a, i) => (
              <div key={a.id} className="flex flex-wrap items-end gap-3">
                <Fl label="Name"><input className="input" value={a.name} onChange={(ev) => setAddons(addons.map((x, k) => (k === i ? { ...x, name: ev.target.value } : x)))} /></Fl>
                <Fl label="Price (₹)"><input type="number" min={1} className="input !w-28" value={a.price} onChange={(ev) => setAddons(addons.map((x, k) => (k === i ? { ...x, price: ev.target.value } : x)))} /></Fl>
                <Fl label="Charged"><select className="input" value={a.unit} onChange={(ev) => setAddons(addons.map((x, k) => (k === i ? { ...x, unit: ev.target.value as Addon['unit'] } : x)))}><option value="rider">Per rider</option><option value="booking">Per booking</option></select></Fl>
                <button type="button" className="btn btn-ghost !py-2" aria-label="Remove add-on" onClick={() => setAddons(addons.filter((_, k) => k !== i))}><Trash2 size={14} /></button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost !py-1.5" onClick={() => setAddons([...addons, { id: `a-${uid()}`, name: '', price: '', unit: 'rider' }])}><Plus size={14} /> Add add-on</button>
          </div>
        </Sec>

        <Sec title="Cancellation policy">
          <div className="grid gap-3 sm:grid-cols-3">
            <Fl label="Full refund up to (days before)"><input type="number" min={1} className="input" value={fullDays} onChange={(ev) => setFullDays(ev.target.value)} /></Fl>
            <Fl label="Partial refund down to (days before)"><input type="number" min={0} className="input" value={partDays} onChange={(ev) => setPartDays(ev.target.value)} /></Fl>
            <Fl label="Partial refund %"><input type="number" min={0} max={100} className="input" value={partPct} onChange={(ev) => setPartPct(ev.target.value)} /></Fl>
          </div>
        </Sec>

        <div className="flex justify-end gap-2"><Link to="/book-rides/organizer" className="btn btn-ghost">Cancel</Link><button className="btn btn-primary !px-7" disabled={saving}>{saving ? 'Saving…' : e ? 'Save changes' : 'Publish ride'}</button></div>
      </form>
    </BookPage>
  )
}

const Sec = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="card p-5"><h2 className="mb-3 text-base font-extrabold">{title}</h2>{children}</section>
const Fl = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block"><span className="mb-1 block text-xs font-semibold text-mute">{label}</span>{children}</label>
