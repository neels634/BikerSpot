// The profile form used by "Create your profile" (/welcome) and the Edit profile dialog.
import { useRef, useState, type ReactNode } from 'react'
import { Camera, Check, Loader2, LocateFixed, Trash2 } from 'lucide-react'
import { Avatar, Field } from '../components/ui'
import { bikes } from '../data/bikes'
import { useStore } from '../store'
import { makeAvatar } from './avatar'
import { INTERESTS, MAX_INTERESTS, RIDING_STYLES, validateProfile, type ProfileDetails } from './fields'

/** The signed-in rider's current details, as the form starts them. */
export function useMyDetails(): ProfileDetails {
  const p = useStore((s) => s.profile)
  const garageBike = useStore((s) => {
    const g = s.garage.find((x) => x.status === 'owned')
    const b = g && bikes.find((x) => x.id === g.bikeId)
    return b ? `${b.brand} ${b.model}` : ''
  })
  return {
    displayName: p.displayName, location: p.location, bio: p.bio, about: p.about,
    ridingSince: p.ridingSince ?? null, ridingStyle: p.ridingStyle ?? '', interests: p.interests ?? [], bike: p.bike || garageBike, avatarUrl: p.avatarUrl ?? null,
  }
}

export function ProfileForm({ initial, onSubmit, submitLabel, secondary, children }: {
  initial: ProfileDetails
  /** Returns an error message, or null when saved. */
  onSubmit: (p: ProfileDetails) => Promise<string | null>
  submitLabel: string
  /** Extra button(s) shown next to the submit button (Cancel, Skip). */
  secondary?: ReactNode
  /** Extra fields rendered at the end of the form. */
  children?: ReactNode
}) {
  const session = useStore((s) => s.session)!
  const hue = useStore((s) => s.hue)
  const thisYear = new Date().getFullYear()
  const [p, setP] = useState(initial)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const set = <K extends keyof ProfileDetails>(k: K, v: ProfileDetails[K]) => setP((x) => ({ ...x, [k]: v }))
  const toggleInterest = (i: string) =>
    set('interests', p.interests.includes(i) ? p.interests.filter((x) => x !== i) : p.interests.length >= MAX_INTERESTS ? p.interests : [...p.interests, i])

  const [locating, setLocating] = useState(false)
  const [locMsg, setLocMsg] = useState<{ text: string; bad: boolean } | null>(null)
  const onDetect = async () => {
    setLocating(true)
    setLocMsg(null)
    try {
      const { detectCity } = await import('./locate')
      const match = await detectCity()
      set('location', match.label)
      setLocMsg({ text: `Set to ${match.label}, ${match.state}. Edit it if that’s not right.`, bad: false })
    } catch (e) {
      setLocMsg({ text: e instanceof Error && e.message ? e.message : 'Couldn’t find your location. Type your city instead.', bad: true })
    } finally {
      setLocating(false)
    }
  }

  const onPhoto = async (f: File | undefined) => {
    if (!f) return
    setPhotoBusy(true)
    setErr('')
    try {
      set('avatarUrl', await makeAvatar(f))
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Couldn’t use that photo.')
    } finally {
      setPhotoBusy(false)
    }
  }

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault()
        const invalid = validateProfile(p, thisYear)
        if (invalid) return setErr(invalid)
        setBusy(true)
        setErr('')
        const failed = await onSubmit(p)
        setBusy(false)
        if (failed) setErr(failed)
      }}
    >
      <div className="flex items-center gap-4">
        {/* Preview with the photo being edited, not the saved one. */}
        {p.avatarUrl ? (
          <img src={p.avatarUrl} alt="Your profile photo" className="h-20 w-20 shrink-0 rounded-full border border-line object-cover" />
        ) : (
          <Avatar username={`preview:${session}`} name={p.displayName || session} hue={hue ?? undefined} size={80} />
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost" disabled={photoBusy} onClick={() => file.current?.click()}>
            {photoBusy ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />} {p.avatarUrl ? 'Change photo' : 'Add photo'}
          </button>
          {p.avatarUrl && <button type="button" className="btn btn-ghost text-bad" onClick={() => set('avatarUrl', null)}><Trash2 size={15} /> Remove</button>}
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Profile photo" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = '' }} />
          <p className="w-full text-[11px] text-mute">Cropped to a square and resized. Location data in the file is removed.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Display name"><input className="input" value={p.displayName} onChange={(e) => set('displayName', e.target.value)} maxLength={40} required /></Field>
        <div>
          <Field label="Location">
            <div className="flex gap-2">
              <input className="input min-w-0 flex-1" value={p.location} onChange={(e) => { set('location', e.target.value); setLocMsg(null) }} maxLength={60} placeholder="e.g. Pune" />
              <button type="button" className="btn btn-ghost shrink-0" disabled={locating} onClick={() => void onDetect()} title="Fill in your city from your location">
                {locating ? <Loader2 size={15} className="animate-spin" /> : <LocateFixed size={15} />} {locating ? 'Finding…' : 'Detect'}
              </button>
            </div>
          </Field>
          <p className={`mt-1 text-xs ${locMsg?.bad ? 'text-bad' : 'text-mute'}`} role={locMsg?.bad ? 'alert' : undefined}>
            {locMsg?.text ?? 'Detect saves only your city name, never your exact location.'}
          </p>
        </div>
      </div>
      <Field label="Bio" hint="One line shown under your name."><input className="input" value={p.bio} onChange={(e) => set('bio', e.target.value)} maxLength={120} placeholder="Weekend ghat rider, chai stop expert" /></Field>
      <Field label="About me"><textarea className="input" rows={4} value={p.about} onChange={(e) => set('about', e.target.value)} maxLength={600} placeholder="How you got into riding, favourite roads, what you’re planning next…" /></Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Riding since">
          <input className="input" type="number" inputMode="numeric" min={1950} max={thisYear} placeholder={String(thisYear - 3)} value={p.ridingSince ?? ''}
            onChange={(e) => set('ridingSince', e.target.value ? Number(e.target.value) : null)} />
        </Field>
        <Field label="Riding style">
          <select className="input" value={p.ridingStyle} onChange={(e) => set('ridingStyle', e.target.value)}>
            <option value="">Not set</option>
            {RIDING_STYLES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Bike you ride">
          <input className="input" list="profile-bikes" value={p.bike} onChange={(e) => set('bike', e.target.value)} maxLength={80} placeholder="e.g. Himalayan 450" />
          <datalist id="profile-bikes">{bikes.map((b) => <option key={b.id} value={`${b.brand} ${b.model}`} />)}</datalist>
        </Field>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-xs font-semibold text-mute">Interests <span className="font-normal">({p.interests.length}/{MAX_INTERESTS})</span></legend>
        <div className="flex flex-wrap gap-2">
          {[...INTERESTS, ...p.interests.filter((i) => !(INTERESTS as readonly string[]).includes(i))].map((i) => {
            const on = p.interests.includes(i)
            return (
              <button key={i} type="button" aria-pressed={on} onClick={() => toggleInterest(i)}
                className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line text-ink/80 hover:bg-surface-2'}`}>
                {on && <Check size={13} />} {i}
              </button>
            )
          })}
        </div>
      </fieldset>

      {children}

      {err && <div role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{err}</div>}
      <div className="flex flex-wrap justify-end gap-2">
        {secondary}
        <button className="btn btn-primary" disabled={busy || photoBusy}>{busy ? <><Loader2 size={15} className="animate-spin" /> Saving…</> : submitLabel}</button>
      </div>
    </form>
  )
}
