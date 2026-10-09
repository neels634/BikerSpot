import { useEffect, useRef, type ReactNode } from 'react'
import { X, Check, ShieldCheck, ShieldAlert, Satellite, BadgeCheck } from 'lucide-react'
import type { Verification } from '../data/types'
import { levelLabel, useStore } from '../store'

export const timeAgo = (t: number | string) => {
  const ms = Date.now() - (typeof t === 'string' ? new Date(t).getTime() : t)
  const m = Math.floor(ms / 60000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d}d`
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const fmtDate = (t: string) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
export const fmtHours = (h: number) => {
  const hh = Math.floor(h)
  const mm = Math.round((h - hh) * 60)
  return `${hh}h${mm ? ` ${mm}m` : ''}`
}
export const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`)

/** Stable colour for riders whose profile hue isn't at hand. */
const hueOf = (u: string) => [...u].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7)

export function Avatar({ username, name, hue, size = 40, src }: { username: string; name?: string; hue?: number; size?: number; src?: string | null }) {
  const mine = useStore((s) => s.session === username)
  const myName = useStore((s) => s.profile.displayName)
  const myHue = useStore((s) => s.hue)
  const myPhoto = useStore((s) => s.profile.avatarUrl)
  const photo = mine ? myPhoto : src
  const label = (mine && myName) || name || username || '?'
  const h = (mine ? myHue : null) ?? hue ?? hueOf(username)
  if (photo) return <img src={photo} alt="" aria-hidden className="shrink-0 rounded-full bg-surface-2 object-cover" style={{ width: size, height: size }} />
  return (
    <div
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full font-display font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, hsl(${h} 70% 48%), hsl(${(h + 40) % 360} 60% 28%))` }}
    >
      {label.trim().charAt(0).toUpperCase()}
    </div>
  )
}

export function Hero({ hue, className = '', children, photo }: { hue: number; className?: string; children?: ReactNode; photo?: string }) {
  return (
    <div
      className={`relative isolate overflow-hidden ${className}`}
      style={{ background: `linear-gradient(180deg, hsl(${hue} 42% 30%) 0%, hsl(${(hue + 22) % 360} 62% 52%) 62%, hsl(${(hue + 30) % 360} 75% 70%) 100%)` }}
    >
      {photo ? (
        <>
          <img src={photo} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-black/55 via-black/5 to-black/10" />
        </>
      ) : (
        <svg className="pointer-events-none absolute inset-0 -z-10 h-full w-full" preserveAspectRatio="xMidYMax slice" viewBox="0 0 400 200" aria-hidden>
          <path d="M0 140 L60 100 L110 128 L180 70 L250 120 L320 84 L400 126 V200 H0Z" fill="#000" opacity=".22" />
          <path d="M0 170 L80 138 L150 160 L240 122 L330 158 L400 138 V200 H0Z" fill="#000" opacity=".38" />
        </svg>
      )}
      {children}
    </div>
  )
}

export function VerificationTag({ level }: { level: Verification }) {
  const map: Record<Verification, { cls: string; icon: ReactNode }> = {
    manual: { cls: 'bg-warn-soft text-warn-ink', icon: <ShieldAlert size={12} /> },
    destination: { cls: 'bg-good-soft text-good-ink', icon: <BadgeCheck size={12} /> },
    gps: { cls: 'bg-info-soft text-info-ink', icon: <Satellite size={12} /> },
    reviewed: { cls: 'bg-violet-soft text-violet-ink', icon: <ShieldCheck size={12} /> },
  }
  return (
    <span className={`tag ${map[level].cls}`} title="Labels reflect the evidence collected for the ride">
      {map[level].icon}
      {levelLabel[level]}
    </span>
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    ref.current?.querySelector<HTMLElement>('input,textarea,select,button')?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={`card max-h-[90vh] w-full overflow-y-auto p-5 ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold">{title}</h2>
          <button className="rounded-full p-1.5 text-mute hover:bg-surface-2 hover:text-ink" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Toast() {
  const toast = useStore((s) => s.toast)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => useStore.setState({ toast: null }), 2600)
    return () => clearTimeout(t)
  }, [toast])
  if (!toast) return null
  return (
    <div role="status" aria-live="polite" className="fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 lg:bottom-6">
      <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2 px-4 py-2.5 text-sm shadow-2xl">
        <Check size={16} className="text-good" /> {toast}
      </div>
    </div>
  )
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="card grid place-items-center gap-2 px-6 py-12 text-center">
      <div className="font-display text-xl font-bold">{title}</div>
      {hint && <p className="max-w-sm text-sm text-mute">{hint}</p>}
      {action}
    </div>
  )
}

export function PageHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-4xl font-extrabold leading-none tracking-tight">{title}</h1>
        {sub && <p className="mt-1.5 text-sm text-mute">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange, flush }: { tabs: { id: T; label: string }[]; value: T; onChange: (v: T) => void; flush?: boolean }) {
  return (
    <div role="tablist" className={`no-scrollbar flex gap-1 overflow-x-auto border-b border-line ${flush ? '' : 'mb-5'}`}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`relative shrink-0 px-4 py-2.5 text-sm font-semibold transition-colors ${value === t.id ? 'text-accent' : 'text-mute hover:text-ink'}`}
        >
          {t.label}
          {value === t.id && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded bg-accent" />}
        </button>
      ))}
    </div>
  )
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="card p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-mute">{label}</div>
      <div className="mt-1 font-display text-3xl font-extrabold leading-none">{value}</div>
      {sub && <div className="mt-1 text-xs text-mute">{sub}</div>}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
    </label>
  )
}
