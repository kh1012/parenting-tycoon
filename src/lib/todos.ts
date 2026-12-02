import { SEED_TODOS } from '../data/seed'
import { MONTH_COUNT, dueDate } from './date'
import type { AppState, TodoItem } from './types'

/** 기본 항목(숨긴 것 제외, 고친 값 반영) 뒤에 직접 더한 항목을 붙인 목록 */
export function buildTodos(state: Pick<AppState, 'custom' | 'edits' | 'hidden'>): TodoItem[] {
  const hidden = new Set(state.hidden)
  const items: TodoItem[] = []
  for (const seed of SEED_TODOS) {
    if (hidden.has(seed.id)) continue
    const edit = state.edits[seed.id]
    items.push({
      id: seed.id,
      month: seed.month,
      category: edit?.category ?? seed.category,
      title: edit?.title ?? seed.title,
      seed,
      edited: edit !== undefined,
    })
  }
  const custom = [...state.custom].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  for (const item of custom) {
    items.push({
      id: item.id,
      month: item.month,
      category: item.category,
      title: item.title,
      custom: item,
      edited: false,
    })
  }
  return items
}

export interface Progress {
  total: number
  done: number
}

export function progressOf(todos: TodoItem[], checks: Record<string, string>): Progress {
  let done = 0
  for (const todo of todos) if (checks[todo.id]) done += 1
  return { total: todos.length, done }
}

/** 달마다 진행 수 */
export function monthProgress(todos: TodoItem[], checks: Record<string, string>): Progress[] {
  const out: Progress[] = Array.from({ length: MONTH_COUNT }, () => ({ total: 0, done: 0 }))
  for (const todo of todos) {
    const slot = out[todo.month]
    if (!slot) continue
    slot.total += 1
    if (checks[todo.id]) slot.done += 1
  }
  return out
}

export function percent(progress: Progress): number {
  return progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100)
}

export interface NextDue {
  todo: TodoItem
  date: string
}

/** 체크하지 않은 항목 가운데 기한이 가장 이른 것 */
export function nextDue(todos: TodoItem[], checks: Record<string, string>, birth: string): NextDue | null {
  let best: NextDue | null = null
  for (const todo of todos) {
    if (checks[todo.id] || !todo.seed?.due) continue
    const date = dueDate(birth, todo.seed.due)
    if (!best || date < best.date) best = { todo, date }
  }
  return best
}
