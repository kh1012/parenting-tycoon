import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { CATEGORIES } from '../data/categories'
import { type MonthTab, monthStageLabel } from '../lib/date'
import { addCustomTodo, editSeedTodo, updateCustomTodo } from '../lib/store'
import type { CategoryId, TodoItem } from '../lib/types'
import { Sheet } from './Sheet'
import { Field } from './ui'

interface Props {
  /** 없으면 새로 추가 */
  todo?: TodoItem
  /** 새로 추가할 때 고를 달 */
  defaultMonth: number
  tabs: MonthTab[]
  onClose: () => void
  /** 저장한 항목이 있는 달 */
  onSaved: (month: number) => void
}

export function TodoEditor({ todo, defaultMonth, tabs, onClose, onSaved }: Props) {
  const seed = todo?.seed
  const [title, setTitle] = useState(todo?.title ?? '')
  const [category, setCategory] = useState<CategoryId>(todo?.category ?? 'life')
  const [month, setMonth] = useState(todo?.month ?? defaultMonth)
  const [detail, setDetail] = useState(todo?.custom?.detail ?? '')

  const trimmed = title.trim()

  function save() {
    if (trimmed === '') return
    if (seed) {
      editSeedTodo(seed.id, {
        title: trimmed === seed.title ? undefined : trimmed,
        category: category === seed.category ? undefined : category,
      })
      onSaved(seed.month)
    } else if (todo?.custom) {
      updateCustomTodo(todo.id, { title: trimmed, category, month, detail: detail.trim() })
      onSaved(month)
    } else {
      addCustomTodo({ title: trimmed, category, month, detail: detail.trim() })
      onSaved(month)
    }
    onClose()
  }

  return (
    <Sheet title={todo ? '할 일 수정' : '할 일 추가'} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <Field label="할 일">
          <input
            className="field"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="예: 소아과 예약 전화"
            enterKeyHint="done"
            maxLength={120}
          />
        </Field>

        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">분류</span>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((meta) => {
              const active = meta.id === category
              return (
                <button
                  key={meta.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(meta.id)}
                  className={`tone-${meta.tone} h-10 rounded-xl border px-3 text-[14px] font-semibold transition-colors ${
                    active
                      ? 'border-transparent bg-[var(--tone-bg)] text-[var(--tone-ink)] ring-2 ring-[var(--tone-ink)]'
                      : 'border-line bg-paper text-ink-2'
                  }`}
                >
                  {meta.label}
                </button>
              )
            })}
          </div>
        </div>

        {seed ? (
          <p className="rounded-xl bg-sand px-3 py-2.5 text-[13.5px] leading-snug text-ink-2">
            기본 항목은 제목과 분류만 고칠 수 있어요. 안내 내용은 그대로 남아요.
          </p>
        ) : (
          <>
            <Field label="달">
              <select className="field" value={month} onChange={(event) => setMonth(Number(event.target.value))}>
                {tabs.map((tab) => (
                  <option key={tab.index} value={tab.index}>
                    {tab.year}년 {tab.month}월 ({monthStageLabel(tab.index)})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="상세 내용 (선택)">
              <textarea
                className="field"
                rows={3}
                value={detail}
                onChange={(event) => setDetail(event.target.value)}
                placeholder="준비물, 장소, 참고할 내용"
              />
            </Field>
          </>
        )}

        <div className="flex gap-2 pt-1">
          {seed && todo?.edited ? (
            <button
              type="button"
              className="btn btn-plain"
              onClick={() => {
                editSeedTodo(seed.id, {})
                onSaved(seed.month)
                onClose()
              }}
            >
              <RotateCcw size={15} />
              기본값으로
            </button>
          ) : null}
          <button type="submit" className="btn btn-primary flex-1" disabled={trimmed === ''}>
            저장
          </button>
        </div>
      </form>
    </Sheet>
  )
}
