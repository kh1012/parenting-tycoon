import { describe, expect, it } from 'vitest'
import { CATEGORY_IDS } from '../data/categories'
import { CHECKPOINTS, COMPARE_ROWS } from '../data/residence'
import { SEED_TODOS } from '../data/seed'
import { NewerFileError, exportJson, parseBackup, readFile } from './backup'
import { MONTH_COUNT } from './date'
import { defaultState, normalize } from './store'
import { buildTodos, monthProgress, nextDue, progressOf } from './todos'

describe('기본 데이터', () => {
  it('id 가 겹치지 않는다', () => {
    const ids = SEED_TODOS.map((todo) => todo.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(COMPARE_ROWS.map((row) => row.id)).size).toBe(COMPARE_ROWS.length)
    expect(new Set(CHECKPOINTS.map((point) => point.id)).size).toBe(CHECKPOINTS.length)
  })

  it('13개 달 모두에 할 일이 있고 분류가 맞다', () => {
    for (let month = 0; month < MONTH_COUNT; month += 1) {
      expect(SEED_TODOS.filter((todo) => todo.month === month).length).toBeGreaterThanOrEqual(2)
    }
    for (const todo of SEED_TODOS) {
      expect(CATEGORY_IDS).toContain(todo.category)
      expect(todo.month).toBeGreaterThanOrEqual(0)
      expect(todo.month).toBeLessThan(MONTH_COUNT)
      expect(todo.id.startsWith(`m${todo.month}-`)).toBe(true)
    }
  })

  it('모든 항목에 상세 가이드가 있다', () => {
    for (const todo of SEED_TODOS) {
      const count = (todo.guide.prepare?.length ?? 0) + (todo.guide.where?.length ?? 0) + (todo.guide.tips?.length ?? 0)
      expect(count, todo.id).toBeGreaterThanOrEqual(2)
    }
  })

  it('출산 직후 연락할 업체 셋이 연락처 카드와 이어진다', () => {
    const kinds = SEED_TODOS.filter((todo) => todo.month === 0 && todo.category === 'urgent').map((todo) => todo.contact)
    expect(kinds).toEqual(['center', 'helper', 'massage'])
  })

  it('낫표를 쓰지 않는다', () => {
    expect(JSON.stringify([SEED_TODOS, COMPARE_ROWS, CHECKPOINTS])).not.toMatch(/[「」『』]/)
  })
})

describe('목록과 진행률', () => {
  it('지운 기본 항목은 빠지고 고친 제목이 반영된다', () => {
    const state = defaultState()
    state.hidden = ['m0-center']
    state.edits = { 'm0-helper': { title: '도우미 업체 전화' } }
    state.custom = [{ id: 'c-1', month: 3, category: 'life', title: '소아과 예약', detail: '', createdAt: '2027-01-01T00:00:00.000Z' }]
    const todos = buildTodos(state)
    expect(todos.some((todo) => todo.id === 'm0-center')).toBe(false)
    expect(todos.find((todo) => todo.id === 'm0-helper')).toMatchObject({ title: '도우미 업체 전화', edited: true })
    expect(todos.at(-1)).toMatchObject({ id: 'c-1', month: 3 })
    expect(todos).toHaveLength(SEED_TODOS.length)
  })

  it('전체와 달마다 진행 수를 센다', () => {
    const todos = buildTodos(defaultState())
    const checks = { 'm0-center': 'x', 'm1-bcg': 'x' }
    expect(progressOf(todos, checks)).toEqual({ total: SEED_TODOS.length, done: 2 })
    const months = monthProgress(todos, checks)
    expect(months[0].done).toBe(1)
    expect(months[1].done).toBe(1)
    expect(months.reduce((sum, m) => sum + m.total, 0)).toBe(SEED_TODOS.length)
  })

  it('체크하지 않은 것 가운데 가장 이른 기한을 고른다', () => {
    const todos = buildTodos(defaultState())
    expect(nextDue(todos, {}, '2027-02-27')?.date).toBe('2027-03-27')
    const checks = { 'm0-birth-report': 'x', 'm1-bcg': 'x' }
    expect(nextDue(todos, checks, '2027-02-27')).toMatchObject({ date: '2027-04-03', todo: { id: 'm1-checkup1' } })
  })
})

describe('백업', () => {
  it('내보낸 글을 다시 읽으면 같은 상태다', () => {
    const state = defaultState()
    state.profile.name = '튼튼이'
    state.checks = { 'm0-center': '2027-02-27T01:00:00.000Z' }
    state.notes = { 'm0-center': '계약 번호 123' }
    state.contacts[0].phone = '031-000-0000'
    state.residence = { choice: 'seoul', seoulGu: '송파구', memo: '', checks: { 'real-home': true } }
    expect(parseBackup(exportJson(state))).toEqual(state)
  })

  it('다른 파일은 거절한다', () => {
    expect(() => parseBackup('not json')).toThrow()
    expect(() => parseBackup('{"app":"other","state":{}}')).toThrow()
    expect(() => parseBackup('{"app":"other","version":2,"data":{}}')).toThrow()
    expect(() => parseBackup('{"app":"parenting-tycoon","version":2,"state":{}}')).toThrow()
    expect(() => parseBackup('[]')).toThrow()
  })

  it('0.5.0 까지 내보낸 백업(version 1, state 키)도 읽고, 용품이 없는 파일인 것을 알려 준다', () => {
    const old = JSON.stringify({ app: 'parenting-tycoon', version: 1, state: { profile: { name: '튼튼이' }, checks: { a: 'x' } } })
    const read = readFile(old)
    expect(read.state.profile.name).toBe('튼튼이')
    expect(read.state.checks).toEqual({ a: 'x' })
    expect(read.state.goods).toEqual([])
    expect(read.hasGoods).toBe(false)
    // version 이 적히지 않은 파일은 1 로 읽는다
    expect(readFile('{"app":"parenting-tycoon","state":{}}').hasGoods).toBe(false)
  })

  it('이 앱보다 새 형식의 파일은 읽지 않는다', () => {
    expect(() => readFile('{"app":"parenting-tycoon","version":3,"data":{}}')).toThrow(NewerFileError)
  })

  it('모르는 값은 버리고 빠진 값은 기본값으로 채운다', () => {
    const state = normalize({
      profile: { name: 3, birthDate: '2027-13-40' },
      checks: { a: 'x', b: 1 },
      custom: [{ id: 'c1', title: '  ', month: 2 }, { id: 'c2', title: '예약', month: 99, category: 'nope' }],
      contacts: [{ id: 'center', kind: 'center', label: '산후조리원', phone: '02-1' }],
      residence: { choice: 'mars' },
    })
    expect(state.profile).toEqual({ name: '', birthDate: '2027-02-27' })
    expect(state.checks).toEqual({ a: 'x' })
    expect(state.custom).toHaveLength(1)
    expect(state.custom[0]).toMatchObject({ id: 'c2', month: 12, category: 'life' })
    expect(state.contacts.map((c) => c.id)).toEqual(['center', 'helper', 'massage', 'office'])
    expect(state.contacts[0].phone).toBe('02-1')
    expect(state.residence.choice).toBe('undecided')
  })
})
