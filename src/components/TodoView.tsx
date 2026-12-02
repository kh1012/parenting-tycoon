import { Building2, Hand, HeartHandshake, Hospital, Phone, Plus, UserRound } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { CATEGORIES } from '../data/categories'
import { type AgeInfo, MONTH_COUNT, currentMonthIndex, diffDays, monthStageLong, monthTabs } from '../lib/date'
import { telHref } from '../lib/platform'
import { removeTodo } from '../lib/store'
import { buildTodos, monthProgress, nextDue, progressOf } from '../lib/todos'
import type { AppState, CategoryId, Contact, ContactKind, TodoItem } from '../lib/types'
import { Dashboard } from './Dashboard'
import { MonthTabs } from './MonthTabs'
import { TodoCard } from './TodoCard'
import { TodoEditor } from './TodoEditor'

interface Props {
  state: AppState
  today: string
  age: AgeInfo
  onEditContact: (contact: Contact) => void
  onOpenResidence: () => void
  onOpenSettings: () => void
}

const CONTACT_ICON: Record<ContactKind, typeof Phone> = {
  center: Hospital,
  helper: HeartHandshake,
  massage: Hand,
  office: Building2,
  custom: UserRound,
}

const QUICK_LABEL: Partial<Record<ContactKind, string>> = {
  center: '조리원',
  helper: '도우미',
  massage: '마사지',
  office: '보건소',
}

type Editor = { mode: 'add' } | { mode: 'edit'; todo: TodoItem }

export function TodoView({ state, today, age, onEditContact, onOpenResidence, onOpenSettings }: Props) {
  const birth = state.profile.birthDate
  const tabs = useMemo(() => monthTabs(birth), [birth])
  const current = currentMonthIndex(birth, today)
  const [selected, setSelected] = useState(current)
  const [filter, setFilter] = useState<CategoryId | 'all'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [editor, setEditor] = useState<Editor | null>(null)

  const todos = useMemo(() => buildTodos(state), [state])
  const overall = progressOf(todos, state.checks)
  const perMonth = useMemo(() => monthProgress(todos, state.checks), [todos, state.checks])
  const next = useMemo(() => nextDue(todos, state.checks, birth), [todos, state.checks, birth])

  const monthTodos = todos.filter((todo) => todo.month === selected)
  const visible = filter === 'all' ? monthTodos : monthTodos.filter((todo) => todo.category === filter)
  const counts = new Map<CategoryId, number>()
  for (const todo of monthTodos) counts.set(todo.category, (counts.get(todo.category) ?? 0) + 1)

  const tab = tabs[selected]
  const selectedProgress = perMonth[selected] ?? { total: 0, done: 0 }
  const currentProgress = perMonth[current] ?? { total: 0, done: 0 }
  // 출산한 달의 1일보다 앞이면 아직 탭 범위 밖이다
  const inRange = diffDays(`${birth.slice(0, 8)}01`, today) >= 0

  function selectMonth(index: number) {
    setSelected(Math.max(0, Math.min(MONTH_COUNT - 1, index)))
    setFilter('all')
    setOpenId(null)
  }

  function jumpToTodo(id: string, month: number) {
    selectMonth(month)
    setOpenId(id)
    // 달이 바뀌어 카드가 그려진 다음 프레임에 그 카드로 스크롤한다
    requestAnimationFrame(() => {
      document.getElementById(`todo-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }

  const quickContacts = state.contacts.filter((contact) => contact.kind !== 'custom')

  return (
    <>
      <header className="flex items-center justify-between px-5 pb-2 pt-3">
        <h1 className="text-[22px] font-extrabold tracking-tight">육아 타이쿤</h1>
        <span className="text-[13px] text-ink-3">첫 1년 체크리스트</span>
      </header>

      <div className="px-4">
        <Dashboard
          name={state.profile.name}
          birth={birth}
          age={age}
          overall={overall}
          remaining={currentProgress.total - currentProgress.done}
          inRange={inRange}
          next={next}
          onJumpToCurrent={() => selectMonth(current)}
          onJumpToTodo={jumpToTodo}
          onEditProfile={onOpenSettings}
        />

        <section className="mt-3 grid grid-cols-4 gap-2" aria-label="빠른 연락처">
          {quickContacts.map((contact) => {
            const Icon = CONTACT_ICON[contact.kind]
            const tel = telHref(contact.phone)
            const label = QUICK_LABEL[contact.kind] ?? contact.label
            const body = (
              <>
                <span
                  className={`grid h-10 w-10 place-items-center rounded-full ${tel ? 'bg-sage-fill text-on-fill' : 'bg-sand text-ink-3'}`}
                >
                  {tel ? <Phone size={18} /> : <Icon size={18} />}
                </span>
                <span className="mt-1.5 block w-full truncate text-center text-[12.5px] font-semibold text-ink">{label}</span>
                <span className="block text-[11.5px] leading-tight text-ink-3">{tel ? '전화 걸기' : '번호 추가'}</span>
              </>
            )
            const className = 'card flex min-w-0 flex-col items-center px-1 py-3'
            return tel ? (
              <a key={contact.id} href={tel} className={className} aria-label={`${contact.label} 전화 걸기`}>
                {body}
              </a>
            ) : (
              <button
                key={contact.id}
                type="button"
                className={className}
                onClick={() => onEditContact(contact)}
                aria-label={`${contact.label} 번호 추가`}
              >
                {body}
              </button>
            )
          })}
        </section>
      </div>

      <div className="sticky-bar mt-3 border-b border-line">
        <MonthTabs tabs={tabs} selected={selected} current={current} progress={perMonth} onSelect={selectMonth} />
      </div>

      <section className="px-4 pt-4" aria-live="polite">
        <div className="mb-2 flex items-end justify-between gap-3 px-1">
          <div>
            <h2 className="text-[19px] font-bold leading-tight">
              {tab.year}년 {tab.month}월
            </h2>
            <p className="text-[13.5px] text-ink-2">{monthStageLong(selected)}</p>
          </div>
          <p className="text-[13.5px] text-ink-2">
            <b className="text-[15px] font-bold text-ink">{selectedProgress.done}</b> / {selectedProgress.total} 완료
          </p>
        </div>

        <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 py-1">
          <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>
            전체 {monthTodos.length}
          </FilterChip>
          {CATEGORIES.filter((meta) => counts.has(meta.id)).map((meta) => (
            <FilterChip key={meta.id} active={filter === meta.id} onClick={() => setFilter(meta.id)}>
              {meta.label} {counts.get(meta.id)}
            </FilterChip>
          ))}
        </div>

        {visible.length === 0 ? (
          <div className="card px-5 py-8 text-center">
            <p className="text-[15px] font-semibold text-ink">이 달에는 할 일이 없어요</p>
            <p className="mt-1 text-[13.5px] text-ink-3">아래 + 단추로 직접 추가할 수 있어요.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visible.map((todo) => (
              <div key={todo.id} id={`todo-${todo.id}`} className="scroll-mt-28">
                <TodoCard
                  todo={todo}
                  checked={Boolean(state.checks[todo.id])}
                  note={state.notes[todo.id] ?? ''}
                  open={openId === todo.id}
                  birth={birth}
                  today={today}
                  born={age.born}
                  contact={todo.seed?.contact ? state.contacts.find((c) => c.kind === todo.seed?.contact) : undefined}
                  residence={state.residence}
                  onToggleOpen={() => setOpenId(openId === todo.id ? null : todo.id)}
                  onEdit={() => setEditor({ mode: 'edit', todo })}
                  onDelete={() => {
                    removeTodo(todo.id, Boolean(todo.seed))
                    setOpenId(null)
                  }}
                  onEditContact={onEditContact}
                  onOpenResidence={onOpenResidence}
                />
              </div>
            ))}
          </div>
        )}

        <p className="mt-5 px-1 text-[12.5px] leading-relaxed text-ink-3">
          금액, 자격, 기한은 2026년 12월에 조사한 내용이에요. 해마다 바뀌니 신청 전에 담당 기관에서 한 번 더 확인해 주세요.
        </p>
      </section>

      <button
        type="button"
        className="fab grid h-14 w-14 place-items-center rounded-full bg-sage-fill text-on-fill"
        aria-label="할 일 추가"
        onClick={() => setEditor({ mode: 'add' })}
      >
        <Plus size={26} />
      </button>

      {editor ? (
        <TodoEditor
          todo={editor.mode === 'edit' ? editor.todo : undefined}
          defaultMonth={selected}
          tabs={tabs}
          onClose={() => setEditor(null)}
          onSaved={(month) => {
            if (month !== selected) selectMonth(month)
          }}
        />
      ) : null}
    </>
  )
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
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
