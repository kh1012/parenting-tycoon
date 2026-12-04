import { useSyncExternalStore } from 'react'
import { CATEGORY_IDS } from '../data/categories'
import { DEFAULT_BIRTH, MONTH_COUNT, isValidYmd } from './date'
import type { AppState, CategoryId, Contact, ContactKind, CustomTodo, GoodsItem, ResidenceChoice } from './types'

export const STORAGE_KEY = 'parenting-tycoon:v1'

const CONTACT_KINDS: ContactKind[] = ['center', 'helper', 'massage', 'office', 'custom']
const RESIDENCE_CHOICES: ResidenceChoice[] = ['undecided', 'bundang', 'seoul']
/** 분류를 적지 않은 용품이 들어가는 분류 */
export const ETC_GROUP = '기타'

export function defaultContacts(): Contact[] {
  return [
    { id: 'center', kind: 'center', label: '산후조리원', name: '', phone: '', memo: '' },
    { id: 'helper', kind: 'helper', label: '산후도우미', name: '', phone: '', memo: '' },
    { id: 'massage', kind: 'massage', label: '출장 마사지', name: '', phone: '', memo: '' },
    { id: 'office', kind: 'office', label: '분당구 보건소/행정복지센터', name: '', phone: '', memo: '' },
  ]
}

export function defaultState(): AppState {
  return {
    v: 1,
    profile: { name: '', birthDate: DEFAULT_BIRTH },
    checks: {},
    notes: {},
    custom: [],
    edits: {},
    hidden: [],
    contacts: defaultContacts(),
    goods: [],
    quickMemo: '',
    residence: { choice: 'undecided', seoulGu: '', memo: '', checks: {} },
    installDismissed: false,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function isCategory(value: unknown): value is CategoryId {
  return typeof value === 'string' && (CATEGORY_IDS as string[]).includes(value)
}

function stringMap(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {}
  const out: Record<string, string> = {}
  for (const [key, v] of Object.entries(value)) if (typeof v === 'string' && v !== '') out[key] = v
  return out
}

function clampMonth(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0
  return Math.max(0, Math.min(MONTH_COUNT - 1, n))
}

/** 가격으로 받는 값: 0 이상의 원 단위 정수. 그 밖은 "아직 넣지 않음"(null) */
export function cleanPrice(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null
  const won = Math.round(value)
  return Number.isSafeInteger(won) ? won : null
}

/** 용품 목록은 늘 만든 순서(같으면 id 순)로 둔다. 두 기기의 목록이 순서만 달라 다른 내용으로 읽히지 않게 한다 */
function sortGoods(goods: GoodsItem[]): GoodsItem[] {
  return goods.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}

/** 저장된 값 · 불러온 백업을 지금 구조에 맞춘다. 모르는 값은 버리고 빠진 값은 기본값으로 채운다 */
export function normalize(raw: unknown): AppState {
  const base = defaultState()
  if (!isRecord(raw)) return base

  const profile = isRecord(raw.profile) ? raw.profile : {}
  const residence = isRecord(raw.residence) ? raw.residence : {}

  const custom: CustomTodo[] = []
  if (Array.isArray(raw.custom)) {
    for (const item of raw.custom) {
      if (!isRecord(item) || typeof item.id !== 'string' || str(item.title).trim() === '') continue
      custom.push({
        id: item.id,
        month: clampMonth(item.month),
        category: isCategory(item.category) ? item.category : 'life',
        title: str(item.title),
        detail: str(item.detail),
        createdAt: str(item.createdAt, new Date().toISOString()),
      })
    }
  }

  const edits: AppState['edits'] = {}
  if (isRecord(raw.edits)) {
    for (const [id, value] of Object.entries(raw.edits)) {
      if (!isRecord(value)) continue
      const edit: { title?: string; category?: CategoryId } = {}
      if (typeof value.title === 'string' && value.title.trim() !== '') edit.title = value.title
      if (isCategory(value.category)) edit.category = value.category
      if (edit.title !== undefined || edit.category !== undefined) edits[id] = edit
    }
  }

  const contacts: Contact[] = []
  if (Array.isArray(raw.contacts)) {
    for (const item of raw.contacts) {
      if (!isRecord(item) || typeof item.id !== 'string') continue
      const kind = CONTACT_KINDS.includes(item.kind as ContactKind) ? (item.kind as ContactKind) : 'custom'
      contacts.push({
        id: item.id,
        kind,
        label: str(item.label, '연락처'),
        name: str(item.name),
        phone: str(item.phone),
        memo: str(item.memo),
      })
    }
  }
  // 기본 카드 넷은 항상 있어야 한다. 백업에 없으면 빈 카드로 채운다
  for (const def of base.contacts) if (!contacts.some((c) => c.id === def.id)) contacts.push(def)
  contacts.sort((a, b) => {
    const ai = base.contacts.findIndex((c) => c.id === a.id)
    const bi = base.contacts.findIndex((c) => c.id === b.id)
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi)
  })

  const goods: GoodsItem[] = []
  if (Array.isArray(raw.goods)) {
    const seen = new Set<string>()
    for (const item of raw.goods) {
      if (!isRecord(item) || typeof item.id !== 'string' || seen.has(item.id) || str(item.name).trim() === '') continue
      seen.add(item.id)
      goods.push({
        id: item.id,
        group: str(item.group).trim() || ETC_GROUP,
        name: str(item.name),
        note: str(item.note),
        price: cleanPrice(item.price),
        boughtAt: typeof item.boughtAt === 'string' && item.boughtAt !== '' ? item.boughtAt : null,
        createdAt: str(item.createdAt, new Date().toISOString()),
      })
    }
  }

  const residenceChecks: Record<string, boolean> = {}
  if (isRecord(residence.checks)) {
    for (const [key, v] of Object.entries(residence.checks)) if (v === true) residenceChecks[key] = true
  }

  return {
    v: 1,
    profile: {
      name: str(profile.name),
      birthDate: isValidYmd(profile.birthDate) ? profile.birthDate : DEFAULT_BIRTH,
    },
    checks: stringMap(raw.checks),
    notes: stringMap(raw.notes),
    custom,
    edits,
    hidden: Array.isArray(raw.hidden) ? raw.hidden.filter((v): v is string => typeof v === 'string') : [],
    contacts,
    goods: sortGoods(goods),
    quickMemo: str(raw.quickMemo),
    residence: {
      choice: RESIDENCE_CHOICES.includes(residence.choice as ResidenceChoice)
        ? (residence.choice as ResidenceChoice)
        : 'undecided',
      seoulGu: str(residence.seoulGu),
      memo: str(residence.memo),
      checks: residenceChecks,
    },
    installDismissed: raw.installDismissed === true,
  }
}

function load(): AppState {
  try {
    const text = localStorage.getItem(STORAGE_KEY)
    return text ? normalize(JSON.parse(text)) : defaultState()
  } catch {
    return defaultState()
  }
}

let state: AppState = typeof localStorage === 'undefined' ? defaultState() : load()
const listeners = new Set<() => void>()
/** 저장에 실패했는지(저장 공간 부족 · 비공개 모드). 설정 화면에서 알린다 */
let saveFailed = false

function persist(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    saveFailed = false
  } catch {
    saveFailed = true
  }
}

export function getState(): AppState {
  return state
}

export function hasSaveFailed(): boolean {
  return saveFailed
}

export function update(recipe: (prev: AppState) => AppState): void {
  const next = recipe(state)
  if (next === state) return
  state = next
  persist()
  for (const listener of listeners) listener()
}

/** 상태가 바뀔 때마다 부른다. 화면은 useAppState 를 쓰고, 이 함수는 동기화(autosync.ts)가 쓴다 */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState)
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

function omit<T>(map: Record<string, T>, key: string): Record<string, T> {
  if (!(key in map)) return map
  const next = { ...map }
  delete next[key]
  return next
}

// ── 할 일 ────────────────────────────────────────────────────

export function toggleCheck(id: string): void {
  update((s) => ({
    ...s,
    checks: s.checks[id] ? omit(s.checks, id) : { ...s.checks, [id]: new Date().toISOString() },
  }))
}

export function setNote(id: string, text: string): void {
  update((s) => ({ ...s, notes: text === '' ? omit(s.notes, id) : { ...s.notes, [id]: text } }))
}

export function addCustomTodo(input: Omit<CustomTodo, 'id' | 'createdAt'>): string {
  const id = newId('c')
  update((s) => ({ ...s, custom: [...s.custom, { ...input, id, createdAt: new Date().toISOString() }] }))
  return id
}

export function updateCustomTodo(id: string, input: Omit<CustomTodo, 'id' | 'createdAt'>): void {
  update((s) => ({ ...s, custom: s.custom.map((t) => (t.id === id ? { ...t, ...input } : t)) }))
}

/** 기본 항목의 제목 · 분류를 고친다. 원래 값과 같으면 고친 기록을 지운다 */
export function editSeedTodo(id: string, edit: { title?: string; category?: CategoryId }): void {
  update((s) => {
    const clean: { title?: string; category?: CategoryId } = {}
    if (edit.title !== undefined) clean.title = edit.title
    if (edit.category !== undefined) clean.category = edit.category
    const empty = clean.title === undefined && clean.category === undefined
    return { ...s, edits: empty ? omit(s.edits, id) : { ...s.edits, [id]: clean } }
  })
}

/** 직접 더한 항목은 지우고, 기본 항목은 숨긴다(설정에서 되돌릴 수 있다) */
export function removeTodo(id: string, isSeed: boolean): void {
  update((s) => ({
    ...s,
    custom: isSeed ? s.custom : s.custom.filter((t) => t.id !== id),
    hidden: isSeed && !s.hidden.includes(id) ? [...s.hidden, id] : s.hidden,
    checks: omit(s.checks, id),
    notes: isSeed ? s.notes : omit(s.notes, id),
  }))
}

export function restoreHidden(): void {
  update((s) => (s.hidden.length === 0 ? s : { ...s, hidden: [] }))
}

// ── 연락처 · 메모 ────────────────────────────────────────────

export function saveContact(contact: Contact): void {
  update((s) => ({
    ...s,
    contacts: s.contacts.some((c) => c.id === contact.id)
      ? s.contacts.map((c) => (c.id === contact.id ? contact : c))
      : [...s.contacts, contact],
  }))
}

export function newContact(): Contact {
  return { id: newId('k'), kind: 'custom', label: '', name: '', phone: '', memo: '' }
}

export function removeContact(id: string): void {
  update((s) => ({ ...s, contacts: s.contacts.filter((c) => c.id !== id || c.kind !== 'custom') }))
}

export function setQuickMemo(text: string): void {
  update((s) => ({ ...s, quickMemo: text }))
}

// ── 용품 ─────────────────────────────────────────────────────

export type GoodsInput = Pick<GoodsItem, 'group' | 'name' | 'note' | 'price'>

function editGoods(id: string, recipe: (item: GoodsItem) => GoodsItem): void {
  update((s) => ({ ...s, goods: s.goods.map((item) => (item.id === id ? recipe(item) : item)) }))
}

export function addGoods(input: GoodsInput, bought = false): string {
  const id = newId('g')
  const now = new Date().toISOString()
  update((s) => ({ ...s, goods: [...s.goods, { ...input, id, boughtAt: bought ? now : null, createdAt: now }] }))
  return id
}

/** 수정 창에서 저장할 때. 구매 표시를 그대로 두면 처음 표시한 시각이 남는다 */
export function updateGoods(id: string, input: GoodsInput, bought: boolean): void {
  editGoods(id, (item) => ({ ...item, ...input, boughtAt: bought ? (item.boughtAt ?? new Date().toISOString()) : null }))
}

export function setGoodsPrice(id: string, price: number | null): void {
  editGoods(id, (item) => ({ ...item, price }))
}

/** 구매 표시를 켜고 끈다 */
export function toggleGoodsBought(id: string): void {
  editGoods(id, (item) => ({ ...item, boughtAt: item.boughtAt ? null : new Date().toISOString() }))
}

export function removeGoods(id: string): void {
  update((s) => ({ ...s, goods: s.goods.filter((item) => item.id !== id) }))
}

// ── 프로필 · 전입지 · 기타 ───────────────────────────────────

export function setProfile(profile: Partial<AppState['profile']>): void {
  update((s) => ({ ...s, profile: { ...s.profile, ...profile } }))
}

export function setResidence(patch: Partial<Omit<AppState['residence'], 'checks'>>): void {
  update((s) => ({ ...s, residence: { ...s.residence, ...patch } }))
}

export function toggleResidenceCheck(id: string): void {
  update((s) => ({
    ...s,
    residence: {
      ...s.residence,
      checks: s.residence.checks[id] ? omit(s.residence.checks, id) : { ...s.residence.checks, [id]: true },
    },
  }))
}

export function dismissInstall(dismissed = true): void {
  update((s) => ({ ...s, installDismissed: dismissed }))
}

export function replaceState(next: AppState): void {
  update(() => next)
}

export function resetAll(): void {
  update(() => defaultState())
}
