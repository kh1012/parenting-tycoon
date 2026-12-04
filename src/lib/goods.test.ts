import { describe, expect, it } from 'vitest'
import { exportJson, parseBackup, readFile } from './backup'
import { DEFAULT_GROUPS, formatWon, groupChoices, groupGoods, lastGroup, parsePrice, priceText, summarize } from './goods'
import { merge } from './merge'
import { defaultState, normalize } from './store'
import type { AppState, GoodsItem } from './types'

const T1 = '2027-01-01T00:00:00.000Z'
const T2 = '2027-01-02T00:00:00.000Z'
const T3 = '2027-01-03T00:00:00.000Z'

function goods(id: string, patch: Partial<GoodsItem> = {}): GoodsItem {
  return { id, group: '식사', name: id, note: '', price: null, boughtAt: null, createdAt: T1, ...patch }
}

function st(items: GoodsItem[]): AppState {
  return { ...defaultState(), goods: items }
}

describe('가격 글', () => {
  it('만 단위로 끊어 읽는다', () => {
    expect(formatWon(0)).toBe('0원')
    expect(formatWon(9_900)).toBe('9,900원')
    expect(formatWon(12_900)).toBe('1만 2,900원')
    expect(formatWon(680_000)).toBe('68만원')
    expect(formatWon(685_000)).toBe('68만 5,000원')
    expect(formatWon(1_150_000)).toBe('115만원')
    expect(formatWon(12_340_000)).toBe('1,234만원')
    expect(formatWon(100_000_000)).toBe('1억원')
    expect(formatWon(123_456_789)).toBe('1억 2,345만 6,789원')
  })

  it('입력 칸에는 쉼표만 넣는다', () => {
    expect(priceText(null)).toBe('')
    expect(priceText(0)).toBe('0')
    expect(priceText(1_150_000)).toBe('1,150,000')
  })

  it('입력한 글을 원으로 바꾼다', () => {
    expect(parsePrice('')).toBeNull()
    expect(parsePrice('  ')).toBeNull()
    expect(parsePrice('0')).toBe(0)
    expect(parsePrice('1,150,000')).toBe(1_150_000)
    expect(parsePrice('12900원')).toBe(12_900)
    expect(parsePrice('115만')).toBe(1_150_000)
    expect(parsePrice('68만 5000')).toBe(685_000)
    expect(parsePrice('68만5,000원')).toBe(685_000)
  })

  it('숫자로 읽을 수 없거나 너무 큰 값은 받지 않는다', () => {
    expect(parsePrice('만')).toBeUndefined()
    expect(parsePrice('-100')).toBeUndefined()
    expect(parsePrice('1.5')).toBeUndefined()
    expect(parsePrice('약 3만')).toBeUndefined()
    expect(parsePrice('1000000000')).toBeUndefined()
    expect(parsePrice('999999999')).toBe(999_999_999)
  })
})

describe('용품 목록', () => {
  it('분류마다 묶고 기본 분류 순서 뒤에 직접 만든 분류를 둔다', () => {
    const items = [
      goods('a', { group: '외출', createdAt: T1 }),
      goods('b', { group: '선물', createdAt: T2 }),
      goods('c', { group: '식사', createdAt: T3 }),
      goods('d', { group: '식사', createdAt: T2 }),
    ]
    const groups = groupGoods(items)
    expect(groups.map((g) => g.group)).toEqual(['식사', '외출', '선물'])
    expect(groups[0].items.map((item) => item.id)).toEqual(['d', 'c'])
    expect(groupChoices(items)).toEqual([...DEFAULT_GROUPS, '선물'])
    expect(groupGoods([])).toEqual([])
    expect(lastGroup(items)).toBe('식사')
    expect(lastGroup([])).toBe('식사')
    expect(lastGroup([goods('z', { group: '위생' })])).toBe('위생')
  })

  it('구매한 금액과 살 것의 금액을 따로 더하고 가격이 없는 것을 센다', () => {
    const summary = summarize([
      goods('a', { price: 1_150_000, boughtAt: T1 }),
      goods('b', { price: 0, boughtAt: T1 }),
      goods('c', { price: null, boughtAt: T1 }),
      goods('d', { price: 30_000 }),
      goods('e'),
    ])
    expect(summary).toEqual({ total: 5, bought: 3, spent: 1_150_000, planned: 30_000, noPrice: 2 })
  })
})

describe('용품 저장', () => {
  it('가격 0 은 남기고, 음수와 숫자가 아닌 값은 넣지 않은 것으로 읽는다', () => {
    const state = normalize({
      goods: [
        { id: 'a', name: '젖병', price: 0, group: '식사', createdAt: T1 },
        { id: 'b', name: '손수건', price: -5, createdAt: T2 },
        { id: 'c', name: '욕조', price: Number.NaN, createdAt: T3 },
        { id: 'd', name: '체온계', price: '89000', createdAt: T3 },
        { id: 'e', name: '매트', price: 12900.4, boughtAt: T2, createdAt: T3 },
      ],
    })
    expect(state.goods.map((item) => item.price)).toEqual([0, null, null, null, 12_900])
    expect(state.goods[1].group).toBe('기타')
    expect(state.goods[4].boughtAt).toBe(T2)
    expect(state.goods[0].boughtAt).toBeNull()
  })

  it('이름이 없거나 id 가 겹치는 것은 버리고 만든 순서로 둔다', () => {
    const state = normalize({
      goods: [
        { id: 'b', name: '나중', createdAt: T2 },
        { id: 'a', name: '먼저', createdAt: T1 },
        { id: 'a', name: '겹침', createdAt: T3 },
        { id: 'x', name: '  ', createdAt: T1 },
        'nope',
      ],
    })
    expect(state.goods.map((item) => item.name)).toEqual(['먼저', '나중'])
    expect(normalize({}).goods).toEqual([])
    expect(normalize({ goods: 'nope' }).goods).toEqual([])
  })

  it('백업으로 내보냈다가 읽으면 그대로다', () => {
    const state = st([goods('a', { price: 0, boughtAt: T2, note: '선물 받음' }), goods('b', { price: 38_000, createdAt: T2 })])
    expect(parseBackup(exportJson(state))).toEqual(state)
    expect(readFile(exportJson(state)).hasGoods).toBe(true)
  })
})

describe('용품 합치기', () => {
  it('두 기기가 더한 용품이 모두 남고 만든 순서로 놓인다', () => {
    const base = st([goods('a')])
    const mine = st([goods('a'), goods('m', { createdAt: T3 })])
    const theirs = st([goods('a'), goods('t', { createdAt: T2 })])
    expect(merge(base, mine, theirs, 'mine').goods.map((item) => item.id)).toEqual(['a', 't', 'm'])
  })

  it('한쪽이 가격을 넣고 다른 쪽이 다른 용품을 구매 표시하면 둘 다 남는다', () => {
    const base = st([goods('a'), goods('b', { createdAt: T2 })])
    const mine = st([goods('a', { price: 38_000 }), goods('b', { createdAt: T2 })])
    const theirs = st([goods('a'), goods('b', { createdAt: T2, boughtAt: T3 })])
    const out = merge(base, mine, theirs, 'mine').goods
    expect(out[0].price).toBe(38_000)
    expect(out[1].boughtAt).toBe(T3)
  })

  it('상대가 지운 용품은 지워지고, 같은 용품을 둘 다 고치면 고른 쪽이 남는다', () => {
    const base = st([goods('a'), goods('b', { createdAt: T2 })])
    const mine = st([goods('a', { price: 100 }), goods('b', { createdAt: T2 })])
    const theirs = st([goods('a', { price: 200 })])
    expect(merge(base, mine, theirs, 'mine').goods).toEqual([goods('a', { price: 100 })])
    expect(merge(base, mine, theirs, 'theirs').goods).toEqual([goods('a', { price: 200 })])
  })
})
