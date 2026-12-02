import { CalendarClock, ChevronRight, ListChecks } from 'lucide-react'
import { type AgeInfo, formatFull, formatMd } from '../lib/date'
import { type NextDue, type Progress, percent } from '../lib/todos'

interface Props {
  name: string
  birth: string
  age: AgeInfo
  overall: Progress
  /** 오늘이 있는 달(출산 전이면 출산한 달)에 남은 할 일 수 */
  remaining: number
  /** 오늘이 탭 범위 안의 달인지. 출산 전이면 false */
  inRange: boolean
  next: NextDue | null
  onJumpToCurrent: () => void
  onJumpToTodo: (id: string, month: number) => void
  onEditProfile: () => void
}

export function Dashboard({
  name,
  birth,
  age,
  overall,
  remaining,
  inRange,
  next,
  onJumpToCurrent,
  onJumpToTodo,
  onEditProfile,
}: Props) {
  const pct = percent(overall)
  return (
    <section className="hero px-5 pb-4 pt-5">
      <button type="button" onClick={onEditProfile} className="flex items-center gap-0.5 text-[14px] font-semibold text-sage-deep">
        {name.trim() || '태명을 정해 주세요'}
        <ChevronRight size={15} />
      </button>

      <div className="mt-1 flex items-end justify-between gap-3">
        <p className="text-[40px] font-extrabold leading-none tracking-tight text-ink">
          {age.born ? (
            <>
              <span className="mr-1.5 text-[18px] font-bold tracking-normal text-ink-2">생후</span>
              {age.days}
              <span className="ml-0.5 text-[20px] font-bold tracking-normal">일</span>
            </>
          ) : age.untilBirth === 0 ? (
            'D-Day'
          ) : (
            `D-${age.untilBirth}`
          )}
        </p>
        <p className="pb-0.5 text-right text-[13px] leading-snug text-ink-2">
          {age.born ? (
            <>
              {age.months}개월 {age.restDays}일
              <br />
              {formatFull(birth)} 출생
            </>
          ) : (
            <>
              출산 예정일
              <br />
              {formatFull(birth)}
            </>
          )}
        </p>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
          <span className="font-semibold text-ink-2">전체 진행률</span>
          <span className="text-ink-2">
            <b className="text-[15px] font-bold text-ink">{pct}%</b> · {overall.done}/{overall.total}
          </span>
        </div>
        <div
          className="bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="전체 진행률"
        >
          <span style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <button type="button" onClick={onJumpToCurrent} className="rounded-2xl bg-white/75 px-3.5 py-3 text-left">
          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-2">
            <ListChecks size={14} />
            {inRange ? '이번 달 남은 할 일' : '출산 달 남은 할 일'}
          </span>
          <span className="mt-1 block text-[20px] font-bold leading-none text-ink">
            {remaining}
            <span className="ml-0.5 text-[13px] font-semibold text-ink-2">개</span>
          </span>
        </button>
        <button
          type="button"
          disabled={!next}
          onClick={() => next && onJumpToTodo(next.todo.id, next.todo.month)}
          className="min-w-0 rounded-2xl bg-white/75 px-3.5 py-3 text-left"
        >
          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-2">
            <CalendarClock size={14} />
            가장 가까운 기한
          </span>
          {next ? (
            <>
              <span className="mt-1 block text-[20px] font-bold leading-none text-ink">{formatMd(next.date)}</span>
              <span className="mt-1 block truncate text-[12.5px] text-ink-2">{next.todo.title}</span>
            </>
          ) : (
            <span className="mt-1 block text-[14px] font-semibold leading-snug text-ink-2">기한 있는 일 완료</span>
          )}
        </button>
      </div>
    </section>
  )
}
