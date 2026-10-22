// Small presentational pieces shared by the planner screens. They use the theme tokens, so they follow light/dark mode.
import type { ReactNode } from 'react'
import { ChevronDown, FlaskConical } from 'lucide-react'
import { plannerProvider } from '../provider.ts'

/** Toggle chip for the planner panels. */
export function Chip({ on, onClick, children, disabled, title }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'border-accent bg-accent text-white' : 'border-line bg-surface-2 text-ink/75 hover:border-mute/50 hover:text-ink'}`}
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
          className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${value === o.id ? 'border-accent bg-accent-soft text-ink ring-1 ring-accent/60' : 'border-line bg-surface-2 text-ink/80 hover:border-mute/50'}`}
        >
          <span className="block text-[13px] font-bold leading-tight">{o.label}</span>
          {o.hint && <span className="mt-0.5 block text-[11px] leading-snug text-mute">{o.hint}</span>}
        </button>
      ))}
    </div>
  )
}

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
      <span className="text-xs font-bold uppercase tracking-wider text-ink/70">{children}</span>
      {hint && <span className="text-[11px] text-mute">{hint}</span>}
    </div>
  )
}

/** Collapsible form section: progressive disclosure keeps the preference form from overwhelming. */
export function Section({ n, title, summary, open, onToggle, children }: { n: number; title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-panel">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-extrabold text-accent-ink">{n}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold text-ink">{title}</span>
          {!open && <span className="mt-0.5 block truncate text-xs text-mute">{summary}</span>}
        </span>
        <ChevronDown size={18} className={`shrink-0 text-mute transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="space-y-5 border-t border-line px-4 pb-4 pt-4">{children}</div>}
    </section>
  )
}


/** Honest labelling: the planner always says what it is and what it is not. */
export function ProtoBadge({ className = '' }: { className?: string }) {
  return (
    <span className={`tag bg-warn-soft text-warn-ink ${className}`} title="Rule-based prototype: no AI model and no live routing, traffic or road-condition data">
      <FlaskConical size={10} /> {plannerProvider.kind === 'prototype' ? 'Prototype · simulated planning' : 'AI-assisted'}
    </span>
  )
}
