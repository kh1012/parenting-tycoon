import { useSyncExternalStore } from 'react'

/** system 은 기기의 화면 모드 설정을 따른다 */
export type ThemeChoice = 'system' | 'light' | 'dark'

/** 테마는 기기마다 따로 두는 화면 설정이라 백업 · 초기화 대상(store.ts)에 넣지 않는다. index.html 의 스크립트도 이 키를 읽는다 */
export const THEME_KEY = 'parenting-tycoon:theme'

/** 주소창 · 상태 표시줄 색. index.html 의 theme-color, src/index.css 의 --color-ivory 와 같은 값 */
export const THEME_COLOR = { light: '#FAF9F6', dark: '#151816' } as const

export function parseTheme(raw: unknown): ThemeChoice {
  return raw === 'light' || raw === 'dark' ? raw : 'system'
}

function readStored(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY))
  } catch {
    return 'system'
  }
}

let choice: ThemeChoice = readStored()
const listeners = new Set<() => void>()

/**
 * 고른 테마를 문서에 건다. 색은 src/index.css 가 html 의 data-theme 을 보고 바꾼다.
 * 첫 화면은 index.html 의 스크립트가 같은 일을 먼저 해 둔다.
 */
function applyTheme(next: ThemeChoice): void {
  const root = document.documentElement
  if (next === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', next)
  // theme-color 메타 태그는 라이트용 · 다크용 둘이다. 직접 고른 테마면 둘 다 그 색으로 맞춘다
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const dark = next === 'dark' || (next === 'system' && meta.media.includes('dark'))
    meta.content = dark ? THEME_COLOR.dark : THEME_COLOR.light
  }
}

export function setTheme(next: ThemeChoice): void {
  if (next === choice) return
  choice = next
  try {
    if (next === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, next)
  } catch {
    // 저장이 막힌 브라우저에서는 이번에 열어 둔 동안만 유지된다
  }
  applyTheme(next)
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTheme(): ThemeChoice {
  return useSyncExternalStore(
    subscribe,
    () => choice,
    () => 'system' as const,
  )
}
