import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BIRTH,
  addDays,
  addMonths,
  ageInfo,
  currentMonthIndex,
  ddayDate,
  diffDays,
  dueDate,
  formatFull,
  formatMd,
  isValidYmd,
  monthTabs,
} from './date'

describe('날짜 계산', () => {
  it('출산 전에는 남은 일수를 센다', () => {
    expect(ageInfo(DEFAULT_BIRTH, '2026-12-02')).toMatchObject({ born: false, untilBirth: 87 })
    expect(ageInfo(DEFAULT_BIRTH, '2027-02-26')).toMatchObject({ born: false, untilBirth: 1 })
  })

  it('출생일이 생후 1일째다', () => {
    expect(ageInfo(DEFAULT_BIRTH, '2027-02-27')).toMatchObject({ born: true, days: 1, months: 0, restDays: 0 })
    expect(ageInfo(DEFAULT_BIRTH, '2027-03-26')).toMatchObject({ days: 28, months: 0, restDays: 27 })
    expect(ageInfo(DEFAULT_BIRTH, '2027-03-27')).toMatchObject({ days: 29, months: 1, restDays: 0 })
    expect(ageInfo(DEFAULT_BIRTH, '2028-02-27')).toMatchObject({ days: 366, months: 12, restDays: 0 })
  })

  it('말일에 태어나면 짧은 달의 말일로 개월을 센다', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2027-12-15', 2)).toBe('2028-02-15')
    expect(ageInfo('2027-01-31', '2027-02-28')).toMatchObject({ months: 1, restDays: 0 })
  })

  it('탭은 출산한 달부터 13개다', () => {
    const tabs = monthTabs(DEFAULT_BIRTH)
    expect(tabs).toHaveLength(13)
    expect(tabs[0]).toEqual({ index: 0, year: 2027, month: 2 })
    expect(tabs[10]).toEqual({ index: 10, year: 2027, month: 12 })
    expect(tabs[11]).toEqual({ index: 11, year: 2028, month: 1 })
    expect(tabs[12]).toEqual({ index: 12, year: 2028, month: 2 })
  })

  it('오늘이 있는 달의 탭을 고른다', () => {
    expect(currentMonthIndex(DEFAULT_BIRTH, '2026-12-02')).toBe(0)
    expect(currentMonthIndex(DEFAULT_BIRTH, '2027-02-27')).toBe(0)
    expect(currentMonthIndex(DEFAULT_BIRTH, '2027-03-01')).toBe(1)
    expect(currentMonthIndex(DEFAULT_BIRTH, '2028-02-10')).toBe(12)
    expect(currentMonthIndex(DEFAULT_BIRTH, '2029-01-01')).toBe(12)
  })

  it('기한과 기념일 날짜를 출생일에서 계산한다', () => {
    expect(dueDate(DEFAULT_BIRTH, { months: 1 })).toBe('2027-03-27')
    expect(dueDate(DEFAULT_BIRTH, { days: 28 })).toBe('2027-03-27')
    expect(dueDate(DEFAULT_BIRTH, { days: 59 })).toBe('2027-04-27')
    expect(ddayDate(DEFAULT_BIRTH, 100)).toBe('2027-06-06')
    expect(ddayDate(DEFAULT_BIRTH, 200)).toBe('2027-09-14')
  })

  it('날짜 글과 검사', () => {
    expect(formatMd('2027-02-27')).toBe('2/27(토)')
    expect(formatFull('2027-02-27')).toBe('2027.2.27(토)')
    expect(diffDays('2027-02-27', '2027-03-01')).toBe(2)
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01')
    expect(isValidYmd('2027-02-30')).toBe(false)
    expect(isValidYmd('2027-2-3')).toBe(false)
    expect(isValidYmd('2028-02-29')).toBe(true)
  })
})
