import {
  CalendarClock,
  Check,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  Lightbulb,
  MapPin,
  PartyPopper,
  Pencil,
  Phone,
  Scale,
  Trash2,
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { ddayDate, diffDays, dueDate, formatFull, formatMd } from '../lib/date'
import { telHref } from '../lib/platform'
import { setNote, toggleCheck } from '../lib/store'
import type { AppState, Contact, TodoItem } from '../lib/types'
import { CategoryBadge } from './ui'

interface Props {
  todo: TodoItem
  checked: boolean
  note: string
  open: boolean
  birth: string
  today: string
  born: boolean
  contact?: Contact
  residence: AppState['residence']
  onToggleOpen: () => void
  onEdit: () => void
  onDelete: () => void
  onEditContact: (contact: Contact) => void
  onOpenResidence: () => void
}

const RESIDENCE_LABEL = { undecided: '아직 정하지 않음', bundang: '분당(성남시)', seoul: '서울' } as const

function GuideBlock({ icon, title, items }: { icon: ReactNode; title: string; items?: string[] }) {
  if (!items || items.length === 0) return null
  return (
    <section>
      <h4 className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-ink-2">
        {icon}
        {title}
      </h4>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item} className="relative pl-3.5 text-[14.5px] leading-[1.55] text-ink">
            <span className="absolute left-0 top-[0.62em] h-1 w-1 rounded-full bg-ink-3" aria-hidden="true" />
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function TodoCard({
  todo,
  checked,
  note,
  open,
  birth,
  today,
  born,
  contact,
  residence,
  onToggleOpen,
  onEdit,
  onDelete,
  onEditContact,
  onOpenResidence,
}: Props) {
  const seed = todo.seed
  const [confirming, setConfirming] = useState(false)

  // 삭제 확인은 3초 안에 한 번 더 눌러야 한다
  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(false), 3000)
    return () => clearTimeout(timer)
  }, [confirming])

  const due = seed?.due ? dueDate(birth, seed.due) : null
  const left = due ? diffDays(today, due) : null
  let dueChip: { text: string; className: string } | null = null
  if (due !== null && left !== null && !checked) {
    if (!born) dueChip = { text: `~${formatMd(due)}`, className: 'bg-sand text-ink-2' }
    else if (left < 0) dueChip = { text: '기한 지남', className: 'bg-coral-soft text-coral' }
    else if (left <= 7) dueChip = { text: left === 0 ? '오늘까지' : `D-${left}`, className: 'bg-amber-soft text-amber-ink' }
    else dueChip = { text: `~${formatMd(due)}`, className: 'bg-sand text-ink-2' }
  }
  const dday = seed?.dday ? ddayDate(birth, seed.dday) : null
  const tel = contact ? telHref(contact.phone) : null
  const summary = seed?.summary ?? (todo.custom?.detail ? todo.custom.detail.split('\n')[0] : '')

  return (
    <article className="card overflow-hidden">
      <div className="flex items-start gap-1 px-4 py-3.5">
        <button
          type="button"
          className="check"
          aria-pressed={checked}
          aria-label={checked ? `${todo.title} 완료 취소` : `${todo.title} 완료`}
          onClick={() => toggleCheck(todo.id)}
        >
          <span className="check-ring">{checked ? <Check size={17} strokeWidth={3} /> : null}</span>
        </button>

        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          aria-expanded={open}
          onClick={onToggleOpen}
        >
          <span className="flex flex-wrap items-center gap-1.5">
            <CategoryBadge category={todo.category} />
            {dueChip ? (
              <span className={`inline-flex h-[22px] items-center rounded-[7px] px-2 text-[12px] font-semibold ${dueChip.className}`}>
                {dueChip.text}
              </span>
            ) : null}
            {dday ? (
              <span className="inline-flex h-[22px] items-center rounded-[7px] bg-sand px-2 text-[12px] font-semibold text-ink-2">
                {seed?.dday}일 = {formatMd(dday)}
              </span>
            ) : null}
          </span>
          <span
            className={`mt-1.5 block text-[16px] font-semibold leading-snug ${checked ? 'text-ink-3 line-through decoration-1' : 'text-ink'}`}
          >
            {todo.title}
          </span>
          {summary && !open ? (
            <span className="mt-0.5 block truncate text-[13.5px] text-ink-3">{summary}</span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={onToggleOpen}
          aria-hidden="true"
          tabIndex={-1}
          className="-mr-2 grid h-9 w-9 flex-none place-items-center text-ink-3"
        >
          <ChevronDown size={20} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <div className="acc" data-open={open} inert={!open}>
        <div>
          <div className="space-y-4 border-t border-line px-4 pb-4 pt-3.5">
            {summary ? <p className="text-[14.5px] leading-[1.55] text-ink-2">{summary}</p> : null}

            {due ? (
              <p className="flex items-start gap-2 rounded-xl bg-sand px-3 py-2.5 text-[14px] leading-snug text-ink">
                <CalendarClock size={17} className="mt-px flex-none text-ink-2" />
                <span>
                  <b className="font-semibold">{formatFull(due)}</b>
                  {seed?.dueNote ?? '까지'}
                  <span className="block text-[12.5px] text-ink-3">출산일 {formatFull(birth)} 기준으로 계산</span>
                </span>
              </p>
            ) : null}

            {dday ? (
              <p className="flex items-center gap-2 rounded-xl bg-sand px-3 py-2.5 text-[14px] text-ink">
                <PartyPopper size={17} className="flex-none text-ink-2" />
                <span>
                  생후 {seed?.dday}일째는 <b className="font-semibold">{formatFull(dday)}</b>
                </span>
              </p>
            ) : null}

            {todo.custom?.detail ? (
              <p className="whitespace-pre-wrap text-[14.5px] leading-[1.55] text-ink">{todo.custom.detail}</p>
            ) : null}

            <GuideBlock icon={<ClipboardList size={15} />} title="준비물" items={seed?.guide.prepare} />
            <GuideBlock icon={<MapPin size={15} />} title="신청처 · 연락할 곳" items={seed?.guide.where} />
            <GuideBlock icon={<Lightbulb size={15} />} title="팁" items={seed?.guide.tips} />

            {contact ? (
              <div className="flex items-center gap-3 rounded-xl bg-sage-soft px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-sage-deep">{contact.label}</p>
                  <p className="truncate text-[14.5px] text-ink">
                    {contact.phone ? [contact.name, contact.phone].filter(Boolean).join(' · ') : '번호가 아직 없어요'}
                  </p>
                </div>
                {tel ? (
                  <a href={tel} className="btn btn-primary btn-sm flex-none">
                    <Phone size={15} />
                    전화
                  </a>
                ) : (
                  <button type="button" className="btn btn-primary btn-sm flex-none" onClick={() => onEditContact(contact)}>
                    번호 추가
                  </button>
                )}
              </div>
            ) : null}

            {seed?.residence ? (
              <div className="flex items-center gap-3 rounded-xl bg-sky-soft px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-sky-deep">아기 전입지</p>
                  <p className="truncate text-[14.5px] text-ink">
                    {RESIDENCE_LABEL[residence.choice]}
                    {residence.choice === 'seoul' && residence.seoulGu ? ` ${residence.seoulGu}` : ''}
                  </p>
                </div>
                <button type="button" className="btn btn-sky btn-sm flex-none bg-paper" onClick={onOpenResidence}>
                  <Scale size={15} />
                  비교 보기
                </button>
              </div>
            ) : null}

            {seed?.guide.links && seed.guide.links.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {seed.guide.links.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-plain btn-sm"
                  >
                    {link.label}
                    <ExternalLink size={14} />
                  </a>
                ))}
              </div>
            ) : null}

            <label className="block">
              <span className="mb-1.5 block text-[13px] font-bold text-ink-2">내 메모</span>
              <textarea
                className="field"
                rows={2}
                value={note}
                placeholder="예약 번호, 담당자, 통화 내용 등"
                onChange={(event) => setNote(todo.id, event.target.value)}
              />
            </label>

            <div className="flex items-center justify-end gap-2">
              <button type="button" className="btn btn-plain btn-sm" onClick={onEdit}>
                <Pencil size={14} />
                수정
              </button>
              <button
                type="button"
                className={`btn btn-sm ${confirming ? 'btn-danger' : 'btn-plain'}`}
                onClick={() => {
                  if (confirming) onDelete()
                  else setConfirming(true)
                }}
              >
                <Trash2 size={14} />
                {confirming ? '한 번 더 누르면 삭제' : '삭제'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}
