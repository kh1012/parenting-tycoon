import type { ReactNode } from 'react'
import { categoryMeta } from '../data/categories'
import type { CategoryId } from '../lib/types'

export function CategoryBadge({ category }: { category: CategoryId }) {
  const meta = categoryMeta(category)
  return <span className={`badge tone-${meta.tone}`}>{meta.label}</span>
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-[12.5px] leading-snug text-ink-3">{hint}</span> : null}
    </label>
  )
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-end justify-between gap-3 px-1">
      <h2 className="text-[17px] font-bold">{children}</h2>
      {aside ? <div className="text-[13px] text-ink-3">{aside}</div> : null}
    </div>
  )
}

export function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-9 flex-none rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors ${
        active ? 'border-ink bg-ink text-ivory' : 'border-line bg-paper text-ink-2'
      }`}
    >
      {children}
    </button>
  )
}
