import { normalize } from './store'
import type { AppState } from './types'

/** 같은 항목을 양쪽이 모두 바꿨을 때 남길 쪽 */
export type Prefer = 'mine' | 'theirs'

/** 키 순서와 상관없이 값이 같은지 */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = Object.keys(left)
  if (keys.length !== Object.keys(right).length) return false
  return keys.every((key) => key in right && same(left[key], right[key]))
}

/** base 에서 한쪽만 바꿨으면 그 값, 둘 다 바꿨으면 prefer 쪽 값. undefined 는 "없음"이다 */
function pick<T>(base: T, mine: T, theirs: T, prefer: Prefer): T {
  const mineChanged = !same(mine, base)
  const theirsChanged = !same(theirs, base)
  if (mineChanged && theirsChanged) return prefer === 'mine' ? mine : theirs
  return mineChanged ? mine : theirs
}

/** 항목마다 pick 한다. 순서는 theirs 의 순서 뒤에 mine 에만 있는 것 */
function mergeEntries<T>(base: Map<string, T>, mine: Map<string, T>, theirs: Map<string, T>, prefer: Prefer): Map<string, T> {
  const out = new Map<string, T>()
  for (const key of new Set([...theirs.keys(), ...mine.keys()])) {
    const value = pick(base.get(key), mine.get(key), theirs.get(key), prefer)
    if (value !== undefined) out.set(key, value)
  }
  return out
}

/**
 * 마지막으로 맞춘 상태(base) 뒤에 이 기기(mine)와 저장소(theirs)가 각각 바꾼 항목을 모두 적용한다.
 * 항목 단위는 체크 하나, 메모 하나, 직접 더한 할 일 하나, 연락처 하나, 용품 하나, 프로필 · 전입지 값 하나다.
 * 시각을 비교하지 않으므로 두 기기의 시계가 달라도 결과가 같다.
 */
export function merge(base: AppState, mine: AppState, theirs: AppState, prefer: Prefer): AppState {
  const value = <T>(get: (state: AppState) => T): T => pick(get(base), get(mine), get(theirs), prefer)

  const record = <T>(get: (state: AppState) => Record<string, T>): Record<string, T> => {
    const map = (state: AppState) => new Map(Object.entries(get(state)))
    return Object.fromEntries(mergeEntries(map(base), map(mine), map(theirs), prefer))
  }

  const list = <T extends { id: string }>(get: (state: AppState) => T[]): T[] => {
    const map = (state: AppState) => new Map(get(state).map((item) => [item.id, item]))
    return [...mergeEntries(map(base), map(mine), map(theirs), prefer).values()]
  }

  const ids = (get: (state: AppState) => string[]): string[] => {
    const map = (state: AppState) => new Map(get(state).map((id) => [id, true]))
    return [...mergeEntries(map(base), map(mine), map(theirs), prefer).keys()]
  }

  // normalize 가 기본 연락처 넷을 채우고 연락처 · 용품의 순서를 맞춘다
  return normalize({
    v: 1,
    profile: {
      name: value((s) => s.profile.name),
      birthDate: value((s) => s.profile.birthDate),
    },
    checks: record((s) => s.checks),
    notes: record((s) => s.notes),
    custom: list((s) => s.custom),
    edits: record((s) => s.edits),
    hidden: ids((s) => s.hidden),
    contacts: list((s) => s.contacts),
    goods: list((s) => s.goods),
    quickMemo: value((s) => s.quickMemo),
    residence: {
      choice: value((s) => s.residence.choice),
      seoulGu: value((s) => s.residence.seoulGu),
      memo: value((s) => s.residence.memo),
      checks: record((s) => s.residence.checks),
    },
    // 홈 화면 안내를 닫았는지는 기기마다 다르다
    installDismissed: mine.installDismissed,
  })
}

/** 기기마다 다른 값(installDismissed)을 뺀 내용이 같은지 */
export function sameShared(a: AppState, b: AppState): boolean {
  return same({ ...a, installDismissed: false }, { ...b, installDismissed: false })
}
