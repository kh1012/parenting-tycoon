import { Check } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { type MonthTab, monthStageLabel } from '../lib/date'
import type { Progress } from '../lib/todos'

interface Props {
  tabs: MonthTab[]
  selected: number
  /** 오늘이 있는 달 */
  current: number
  progress: Progress[]
  onSelect: (index: number) => void
}

export function MonthTabs({ tabs, selected, current, progress, onSelect }: Props) {
  const scroller = useRef<HTMLDivElement>(null)

  // 고른 탭이 가운데 오도록 가로로만 움직인다
  useEffect(() => {
    const box = scroller.current
    const el = box?.querySelector<HTMLElement>(`[data-index="${selected}"]`)
    if (!box || !el) return
    const left = el.offsetLeft - (box.clientWidth - el.clientWidth) / 2
    box.scrollTo({ left, behavior: 'smooth' })
  }, [selected])

  return (
    <div ref={scroller} className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-2.5" role="tablist" aria-label="월별 할 일">
      {tabs.map((tab) => {
        const active = tab.index === selected
        const p = progress[tab.index] ?? { total: 0, done: 0 }
        const allDone = p.total > 0 && p.done === p.total
        return (
          <button
            key={tab.index}
            type="button"
            role="tab"
            aria-selected={active}
            data-index={tab.index}
            onClick={() => onSelect(tab.index)}
            className={`relative flex h-[58px] min-w-[66px] flex-none flex-col items-center justify-center rounded-2xl border px-2 transition-colors ${
              active ? 'border-sage-fill bg-sage-fill text-on-fill' : 'border-line bg-paper text-ink'
            }`}
          >
            <span className="flex items-center gap-1 text-[16px] font-bold leading-none">
              {tab.month}월
              {allDone ? <Check size={14} strokeWidth={3} className={active ? 'text-on-fill' : 'text-sage-deep'} /> : null}
            </span>
            <span className={`mt-1.5 text-[11.5px] leading-none ${active ? 'text-on-fill/85' : 'text-ink-3'}`}>
              {monthStageLabel(tab.index)}
            </span>
            {tab.index === current ? (
              <span
                className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${active ? 'bg-on-fill' : 'bg-coral'}`}
                aria-label="이번 달"
              />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
