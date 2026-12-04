import type { GoodsItem } from './types'

/** 처음부터 고를 수 있는 분류. 화면에서도 이 순서로 보인다 */
export const DEFAULT_GROUPS = ['식사', '수면', '위생', '보안', '건강', '일상', '외출']

export interface GoodsGroup {
  group: string
  items: GoodsItem[]
}

function byCreated(a: GoodsItem, b: GoodsItem): number {
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
}

/** 용품이 있는 분류 이름. 기본 분류가 먼저, 직접 만든 분류는 처음 만든 순서 */
export function usedGroups(items: GoodsItem[]): string[] {
  const used = new Set<string>()
  for (const item of [...items].sort(byCreated)) used.add(item.group)
  return [...DEFAULT_GROUPS.filter((group) => used.has(group)), ...[...used].filter((group) => !DEFAULT_GROUPS.includes(group))]
}

/** 고를 수 있는 분류 이름: 기본 분류 뒤에 직접 만든 분류 */
export function groupChoices(items: GoodsItem[]): string[] {
  return [...DEFAULT_GROUPS, ...usedGroups(items).filter((group) => !DEFAULT_GROUPS.includes(group))]
}

/** 분류마다 묶는다. 분류 안에서는 만든 순서 */
export function groupGoods(items: GoodsItem[]): GoodsGroup[] {
  const sorted = [...items].sort(byCreated)
  return usedGroups(items).map((group) => ({ group, items: sorted.filter((item) => item.group === group) }))
}

/** 새로 추가할 때 먼저 골라 둘 분류: 가장 최근에 더한 용품의 분류, 용품이 없으면 첫 기본 분류 */
export function lastGroup(items: GoodsItem[]): string {
  let latest: GoodsItem | null = null
  for (const item of items) if (!latest || byCreated(item, latest) > 0) latest = item
  return latest?.group ?? DEFAULT_GROUPS[0]
}

export interface GoodsSummary {
  total: number
  bought: number
  /** 구매한 것의 가격 합계(가격을 넣은 것만) */
  spent: number
  /** 아직 사지 않은 것의 가격 합계(가격을 넣은 것만) */
  planned: number
  /** 가격을 아직 넣지 않은 것의 수 */
  noPrice: number
}

export function summarize(items: GoodsItem[]): GoodsSummary {
  const out: GoodsSummary = { total: items.length, bought: 0, spent: 0, planned: 0, noPrice: 0 }
  for (const item of items) {
    if (item.boughtAt) out.bought += 1
    if (item.price === null) out.noPrice += 1
    else if (item.boughtAt) out.spent += item.price
    else out.planned += item.price
  }
  return out
}

function comma(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** 1150000 → "115만원", 685000 → "68만 5,000원", 9900 → "9,900원" */
export function formatWon(won: number): string {
  const eok = Math.floor(won / 100_000_000)
  const man = Math.floor((won % 100_000_000) / 10_000)
  const rest = won % 10_000
  const parts: string[] = []
  if (eok > 0) parts.push(`${comma(eok)}억`)
  if (man > 0) parts.push(`${comma(man)}만`)
  if (rest > 0 || parts.length === 0) parts.push(comma(rest))
  return `${parts.join(' ')}원`
}

/** 입력 칸에 보여 줄 글: 1150000 → "1,150,000". 값이 없으면 빈 글 */
export function priceText(won: number | null): string {
  return won === null ? '' : comma(won)
}

/** 넣을 수 있는 가장 큰 가격(원). 입력 칸이 이보다 긴 숫자를 받지 않는다 */
export const MAX_PRICE = 999_999_999

/**
 * 입력 칸의 글을 원 단위 숫자로 바꾼다. 쉼표, 공백, "원"은 무시하고 "115만", "68만 5000"도 받는다.
 * 비었으면 null(아직 넣지 않음), 숫자로 읽을 수 없거나 너무 크면 undefined
 */
export function parsePrice(text: string): number | null | undefined {
  const clean = text.replace(/[\s,원]/g, '')
  if (clean === '') return null
  const match = /^(?:(\d+)만)?(\d*)$/.exec(clean)
  if (!match || (match[1] === undefined && match[2] === '')) return undefined
  const won = Number(match[1] ?? 0) * 10_000 + Number(match[2] || 0)
  return Number.isSafeInteger(won) && won <= MAX_PRICE ? won : undefined
}
