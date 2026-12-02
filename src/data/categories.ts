import type { CategoryId } from '../lib/types'

export interface CategoryMeta {
  id: CategoryId
  label: string
  /** 배지 바탕 · 글자 색(index.css 의 토큰 이름) */
  tone: string
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 'urgent', label: '긴급/연락', tone: 'coral' },
  { id: 'admin', label: '행정/지원금', tone: 'sky' },
  { id: 'health', label: '예방접종/검진', tone: 'sage' },
  { id: 'care', label: '보육/예약', tone: 'lilac' },
  { id: 'goods', label: '육아용품/준비', tone: 'amber' },
  { id: 'life', label: '육아/생활', tone: 'rose' },
]

export const CATEGORY_IDS: CategoryId[] = CATEGORIES.map((c) => c.id)

export function categoryMeta(id: CategoryId): CategoryMeta {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0]
}
