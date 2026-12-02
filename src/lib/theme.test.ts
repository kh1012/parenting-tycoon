import { describe, expect, it } from 'vitest'
import html from '../../index.html?raw'
import { parseTheme, THEME_COLOR, THEME_KEY } from './theme'

describe('테마 설정', () => {
  it('저장값이 light · dark 가 아니면 system 으로 본다', () => {
    expect(parseTheme('light')).toBe('light')
    expect(parseTheme('dark')).toBe('dark')
    expect(parseTheme('system')).toBe('system')
    expect(parseTheme(null)).toBe('system')
    expect(parseTheme('blue')).toBe('system')
  })

  it('index.html 의 첫 화면 스크립트가 같은 저장 키와 색을 쓴다', () => {
    const script = html.slice(html.indexOf('<script>'), html.indexOf('</script>'))
    expect(script).toContain(`'${THEME_KEY}'`)
    expect(script).toContain(`'${THEME_COLOR.light}'`)
    expect(script).toContain(`'${THEME_COLOR.dark}'`)
    expect(html).toContain(`content="${THEME_COLOR.light}" media="(prefers-color-scheme: light)"`)
    expect(html).toContain(`content="${THEME_COLOR.dark}" media="(prefers-color-scheme: dark)"`)
  })
})
