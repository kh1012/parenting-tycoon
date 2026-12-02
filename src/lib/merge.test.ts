import { describe, expect, it } from 'vitest'
import { merge, sameShared } from './merge'
import { defaultState } from './store'
import type { AppState, Contact, CustomTodo } from './types'

function st(patch: Partial<AppState> = {}): AppState {
  return { ...defaultState(), ...patch }
}

function todo(id: string, title = id): CustomTodo {
  return { id, month: 1, category: 'life', title, detail: '', createdAt: '2027-01-01T00:00:00.000Z' }
}

function withContact(state: AppState, id: string, patch: Partial<Contact>): AppState {
  return { ...state, contacts: state.contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)) }
}

const T1 = '2027-03-01T00:00:00.000Z'
const T2 = '2027-03-02T00:00:00.000Z'

describe('두 기기 내용 합치기', () => {
  it('서로 다른 항목을 고치면 둘 다 남는다', () => {
    const base = st()
    const mine = st({ checks: { a: T1 } })
    const theirs = st({ checks: { b: T2 }, notes: { b: '서류 챙김' } })
    const out = merge(base, mine, theirs, 'mine')
    expect(out.checks).toEqual({ a: T1, b: T2 })
    expect(out.notes).toEqual({ b: '서류 챙김' })
  })

  it('내가 푼 체크는 상대가 그대로 두었으면 풀린다', () => {
    const base = st({ checks: { a: T1, b: T1 } })
    const mine = st({ checks: { b: T1 } })
    const theirs = st({ checks: { a: T1, b: T1 } })
    expect(merge(base, mine, theirs, 'mine').checks).toEqual({ b: T1 })
  })

  it('상대가 푼 체크는 내가 그대로 두었으면 풀린다', () => {
    const base = st({ checks: { a: T1 } })
    const mine = st({ checks: { a: T1 } })
    const theirs = st({ checks: {} })
    expect(merge(base, mine, theirs, 'mine').checks).toEqual({})
  })

  it('상대가 지운 할 일은 지워지고 내가 더한 할 일은 남는다', () => {
    const base = st({ custom: [todo('c-1'), todo('c-2')] })
    const mine = st({ custom: [todo('c-1'), todo('c-2'), todo('c-3')] })
    const theirs = st({ custom: [todo('c-2')] })
    expect(merge(base, mine, theirs, 'mine').custom.map((t) => t.id)).toEqual(['c-2', 'c-3'])
  })

  it('목록 순서는 상대 순서 뒤에 내가 새로 더한 것이 온다', () => {
    const base = st({ custom: [todo('c-1')] })
    const mine = st({ custom: [todo('c-1'), todo('c-mine')] })
    const theirs = st({ custom: [todo('c-theirs'), todo('c-1')] })
    expect(merge(base, mine, theirs, 'mine').custom.map((t) => t.id)).toEqual(['c-theirs', 'c-1', 'c-mine'])
  })

  it('같은 항목을 둘 다 고쳤으면 고른 쪽 값이 남는다', () => {
    const base = st({ quickMemo: '처음' })
    const mine = st({ quickMemo: '내 글' })
    const theirs = st({ quickMemo: '상대 글' })
    expect(merge(base, mine, theirs, 'mine').quickMemo).toBe('내 글')
    expect(merge(base, mine, theirs, 'theirs').quickMemo).toBe('상대 글')
  })

  it('한쪽만 고친 항목은 고른 쪽과 상관없이 고친 값이 남는다', () => {
    const base = st({ quickMemo: '처음' })
    const changed = st({ quickMemo: '고친 글' })
    expect(merge(base, base, changed, 'mine').quickMemo).toBe('고친 글')
    expect(merge(base, changed, base, 'theirs').quickMemo).toBe('고친 글')
  })

  it('연락처는 카드마다 따로 합친다', () => {
    const base = st()
    const mine = withContact(base, 'center', { phone: '031-111-1111' })
    const theirs = withContact(base, 'helper', { name: '김도우미' })
    const out = merge(base, mine, theirs, 'mine')
    expect(out.contacts.find((c) => c.id === 'center')?.phone).toBe('031-111-1111')
    expect(out.contacts.find((c) => c.id === 'helper')?.name).toBe('김도우미')
    expect(out.contacts.map((c) => c.id)).toEqual(['center', 'helper', 'massage', 'office'])
  })

  it('프로필과 전입지는 값마다 따로 합친다', () => {
    const base = st()
    const mine = st({ profile: { ...base.profile, name: '튼튼이' }, residence: { ...base.residence, checks: { p1: true } } })
    const theirs = st({
      profile: { ...base.profile, birthDate: '2027-03-03' },
      residence: { ...base.residence, choice: 'bundang', checks: { p2: true } },
    })
    const out = merge(base, mine, theirs, 'mine')
    expect(out.profile).toEqual({ name: '튼튼이', birthDate: '2027-03-03' })
    expect(out.residence.choice).toBe('bundang')
    expect(out.residence.checks).toEqual({ p1: true, p2: true })
  })

  it('지운 기본 항목은 숨김과 되돌리기가 각각 전달된다', () => {
    const base = st({ hidden: ['m0-a'] })
    const mine = st({ hidden: [] })
    const theirs = st({ hidden: ['m0-a', 'm1-b'] })
    expect(merge(base, mine, theirs, 'mine').hidden).toEqual(['m1-b'])
  })

  it('기본 항목을 고친 값도 항목마다 합친다', () => {
    const base = st({ edits: { 'm0-a': { title: '옛 제목' } } })
    const mine = st({ edits: {} })
    const theirs = st({ edits: { 'm0-a': { title: '옛 제목' }, 'm1-b': { category: 'health' } } })
    expect(merge(base, mine, theirs, 'mine').edits).toEqual({ 'm1-b': { category: 'health' } })
  })

  it('홈 화면 안내를 닫았는지는 내 기기 값을 그대로 둔다', () => {
    const base = st()
    const mine = st({ installDismissed: true })
    const theirs = st({ installDismissed: false, quickMemo: '상대 글' })
    const out = merge(base, mine, theirs, 'theirs')
    expect(out.installDismissed).toBe(true)
    expect(out.quickMemo).toBe('상대 글')
  })

  it('처음 연결할 때는 두 기기 내용을 모으고 겹치면 저장소 값이 남는다', () => {
    const mine = st({ checks: { a: T1 }, quickMemo: '내 글', custom: [todo('c-mine')] })
    const theirs = st({ checks: { b: T2 }, quickMemo: '저장소 글', custom: [todo('c-theirs')] })
    const out = merge(defaultState(), mine, theirs, 'theirs')
    expect(out.checks).toEqual({ a: T1, b: T2 })
    expect(out.quickMemo).toBe('저장소 글')
    expect(out.custom.map((t) => t.id)).toEqual(['c-theirs', 'c-mine'])
  })
})

describe('함께 쓰는 내용이 같은지', () => {
  it('기기마다 다른 값과 키 순서는 보지 않는다', () => {
    const a = st({ installDismissed: true, custom: [todo('c-1')] })
    const reordered = { createdAt: '2027-01-01T00:00:00.000Z', detail: '', title: 'c-1', category: 'life', month: 1, id: 'c-1' } as CustomTodo
    const b = st({ installDismissed: false, custom: [reordered] })
    expect(sameShared(a, b)).toBe(true)
  })

  it('값이 하나라도 다르면 다르다', () => {
    expect(sameShared(st(), st({ checks: { a: T1 } }))).toBe(false)
    expect(sameShared(st({ hidden: ['a'] }), st({ hidden: [] }))).toBe(false)
  })
})
