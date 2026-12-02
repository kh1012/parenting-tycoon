import type { Due } from './types'

/** 출산 예정일 기본값 */
export const DEFAULT_BIRTH = '2027-02-27'
/** 탭 수: 출산한 달부터 첫 돌이 있는 달까지 */
export const MONTH_COUNT = 13

const DAY = 86_400_000
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function parts(ymd: string): [number, number, number] {
  const [y, m, d] = ymd.split('-').map(Number)
  return [y, m, d]
}

function utc(ymd: string): number {
  const [y, m, d] = parts(ymd)
  return Date.UTC(y, m - 1, d)
}

function fromUtc(ms: number): string {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

export function isValidYmd(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return fromUtc(utc(value)) === value
}

export function todayYmd(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** to - from (일) */
export function diffDays(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / DAY)
}

export function addDays(ymd: string, days: number): string {
  return fromUtc(utc(ymd) + days * DAY)
}

/** 개월을 더한다. 그 달에 같은 날이 없으면 말일로 맞춘다(1/31 + 1개월 = 2/28) */
export function addMonths(ymd: string, months: number): string {
  const [y, m, d] = parts(ymd)
  const total = y * 12 + (m - 1) + months
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate()
  return `${ny}-${pad(nm)}-${pad(Math.min(d, last))}`
}

export interface AgeInfo {
  born: boolean
  /** 출산 전: 남은 일수 */
  untilBirth: number
  /** 출산 뒤: 생후 며칠째(출생일이 1일째) */
  days: number
  /** 출산 뒤: 만 개월 수 */
  months: number
  /** 만 개월 수를 뺀 나머지 일수 */
  restDays: number
}

export function ageInfo(birth: string, today: string): AgeInfo {
  const d = diffDays(birth, today)
  if (d < 0) return { born: false, untilBirth: -d, days: 0, months: 0, restDays: 0 }
  const [by, bm] = parts(birth)
  const [ty, tm] = parts(today)
  let months = (ty - by) * 12 + (tm - bm)
  if (addMonths(birth, months) > today) months -= 1
  return {
    born: true,
    untilBirth: 0,
    days: d + 1,
    months,
    restDays: diffDays(addMonths(birth, months), today),
  }
}

export interface MonthTab {
  index: number
  year: number
  month: number
}

/** 출산한 달부터 13개 달 */
export function monthTabs(birth: string): MonthTab[] {
  const [y, m] = parts(birth)
  return Array.from({ length: MONTH_COUNT }, (_, index) => {
    const total = y * 12 + (m - 1) + index
    return { index, year: Math.floor(total / 12), month: (total % 12) + 1 }
  })
}

/** 오늘이 몇 번째 탭의 달인지. 출산 전이면 0, 첫 돌이 지난 뒤면 12 */
export function currentMonthIndex(birth: string, today: string): number {
  const [by, bm] = parts(birth)
  const [ty, tm] = parts(today)
  const diff = (ty - by) * 12 + (tm - bm)
  return Math.max(0, Math.min(MONTH_COUNT - 1, diff))
}

export function dueDate(birth: string, due: Due): string {
  return 'days' in due ? addDays(birth, due.days) : addMonths(birth, due.months)
}

/** 생후 n일째 날짜(출생일이 1일째) */
export function ddayDate(birth: string, nth: number): string {
  return addDays(birth, nth - 1)
}

export function weekday(ymd: string): string {
  return WEEKDAYS[new Date(utc(ymd)).getUTCDay()]
}

/** 3/27(토) */
export function formatMd(ymd: string): string {
  const [, m, d] = parts(ymd)
  return `${m}/${d}(${weekday(ymd)})`
}

/** 2027.2.27(토) */
export function formatFull(ymd: string): string {
  const [y, m, d] = parts(ymd)
  return `${y}.${m}.${d}(${weekday(ymd)})`
}

/** 탭 아래 작은 글: 출산한 달, n개월, 첫 돌 */
export function monthStageLabel(index: number): string {
  if (index === 0) return '출산·직후'
  if (index === MONTH_COUNT - 1) return '첫 돌'
  return `${index}개월`
}

/** 목록 머리에 쓰는 긴 이름 */
export function monthStageLong(index: number): string {
  if (index === 0) return '출산 당일 ~ 말일'
  if (index === MONTH_COUNT - 1) return '생후 12개월 · 첫 돌'
  return `생후 ${index}개월`
}
