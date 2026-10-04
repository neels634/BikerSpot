// Small presentational pieces shared by the planner screens. Dark variants match the Bikes / Book Rides search panels.
import type { ReactNode } from 'react'
import { ChevronDown, FlaskConical } from 'lucide-react'
import { plannerProvider } from '../provider.ts'

/** Dark-surface toggle chip (the shared `.chip` class is light-only). */
export function Chip({ on, onClick, children, disabled, title }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'border-accent bg-accent text-white' : 'border-white/10 bg-night text-white/75 hover:border-white/25 hover:text-white'}`}
    >
      {children}
    </button>
  )
}

export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { id: T; label: string; hint?: string; disabled?: boolean }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          disabled={o.disabled}
          onClick={() => onChange(o.id)}
          className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${value === o.id ? 'border-accent bg-accent/20 text-white ring-1 ring-accent/60' : 'border-white/10 bg-night text-white/80 hover:border-white/25'}`}
        >
          <span className="block text-[13px] font-bold leading-tight">{o.label}</span>
          {o.hint && <span className="mt-0.5 block text-[11px] leading-snug text-white/55">{o.hint}</span>}
        </button>
      ))}
    </div>
  )
}

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
      <span className="text-xs font-bold uppercase tracking-wider text-white/70">{children}</span>
      {hint && <span className="text-[11px] text-white/45">{hint}</span>}
    </div>
  )
}

/** Collapsible form section: progressive disclosure keeps the preference form from overwhelming. */
export function Section({ n, title, summary, open, onToggle, children }: { n: number; title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-white/10 bg-night/60">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/25 text-[11px] font-extrabold text-accent-2">{n}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold text-white">{title}</span>
          {!open && <span className="mt-0.5 block truncate text-xs text-white/55">{summary}</span>}
        </span>
        <ChevronDown size={18} className={`shrink-0 text-white/60 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="space-y-5 border-t border-white/10 px-4 pb-4 pt-4">{children}</div>}
    </section>
  )
}

export const darkInput = 'input !border-white/10 !bg-night !text-white placeholder:!text-white/35'

/** Honest labelling: the planner always says what it is and what it is not. */
export function ProtoBadge({ className = '' }: { className?: string }) {
  return (
    <span className={`tag bg-[#fbf0d6] text-[#8a5d00] ${className}`} title="Rule-based prototype: no AI model and no live routing, traffic or road-condition data">
      <FlaskConical size={10} /> {plannerProvider.kind === 'prototype' ? 'Prototype · simulated planning' : 'AI-assisted'}
    </span>
  )
}
