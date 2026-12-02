import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// 빌드된 CSS 가 아니라 원문을 읽는다. node API 를 쓰므로 src 밖(tsconfig.node.json 범위)에 둔다
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

/** 블록 여는 자리부터 짝이 맞는 닫는 중괄호까지의 안쪽 글 */
function blockAfter(source: string, opener: string): string {
  const start = source.indexOf(opener)
  if (start < 0) throw new Error(`${opener} 블록이 없다`)
  const open = source.indexOf('{', start)
  let depth = 0
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1
    else if (source[i] === '}') {
      depth -= 1
      if (depth === 0) return source.slice(open + 1, i)
    }
  }
  throw new Error(`${opener} 블록이 닫히지 않았다`)
}

function vars(block: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const match of block.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) out.set(match[1], match[2].trim())
  return out
}

const themeBlock = vars(blockAfter(css, '@theme'))
// 첫 :root 블록이 라이트 값이다
const rootBlock = vars(blockAfter(css, ':root {'))
const darkBlock = vars(blockAfter(css, '@variant dark'))

const light = new Map([...themeBlock, ...rootBlock])
const dark = new Map([...light, ...darkBlock])

function luminance(hex: string): number {
  const value = hex.replace('#', '')
  const channel = (index: number) => {
    const c = Number.parseInt(value.slice(index, index + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4)
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** 글자색 · 바탕색 짝. 화면에서 실제로 겹쳐 쓰는 것만 */
const TEXT_PAIRS: [string, string][] = [
  ['--color-ink', '--color-ivory'],
  ['--color-ink', '--color-paper'],
  ['--color-ink', '--color-sand'],
  ['--color-ink', '--color-raised'],
  ['--color-ink-2', '--color-ivory'],
  ['--color-ink-2', '--color-paper'],
  ['--color-ink-2', '--color-sand'],
  ['--color-ink-3', '--color-ivory'],
  ['--color-ink-3', '--color-paper'],
  ['--color-sage-deep', '--color-ivory'],
  ['--color-sage-deep', '--color-paper'],
  ['--color-sage-deep', '--color-sage-soft'],
  ['--color-sky-deep', '--color-paper'],
  ['--color-sky-deep', '--color-sky-soft'],
  ['--color-coral', '--color-paper'],
  ['--color-coral', '--color-coral-soft'],
  ['--color-amber-ink', '--color-paper'],
  ['--color-amber-ink', '--color-amber-soft'],
  ['--color-on-fill', '--color-sage-fill'],
  ['--color-ivory', '--color-ink'],
  ['--color-ink', '--hero-from'],
  ['--color-ink', '--hero-to'],
  ['--color-ink-2', '--hero-from'],
  ['--color-ink-2', '--hero-to'],
  ['--tone-coral-ink', '--tone-coral-bg'],
  ['--tone-sky-ink', '--tone-sky-bg'],
  ['--tone-sage-ink', '--tone-sage-bg'],
  ['--tone-lilac-ink', '--tone-lilac-bg'],
  ['--tone-amber-ink', '--tone-amber-bg'],
  ['--tone-rose-ink', '--tone-rose-bg'],
]

describe('다크 테마 색', () => {
  it('다크는 설정에서 고른 때와 OS 를 따르는 때 둘 다에 걸린다', () => {
    const variant = blockAfter(css, '@custom-variant dark')
    expect(variant).toContain("[data-theme='dark']")
    expect(variant).toContain('@media (prefers-color-scheme: dark)')
    expect(variant).toContain(":not([data-theme='light']")
    expect(variant.match(/@slot/g)?.length).toBe(2)
  })

  it('색 토큰마다 다크 값이 있다', () => {
    const colorNames = [...light.keys()].filter(
      (name) => name.startsWith('--color-') || name.startsWith('--tone-') || name.startsWith('--hero-'),
    )
    expect(colorNames.length).toBeGreaterThan(30)
    const missing = colorNames.filter((name) => !darkBlock.has(name))
    expect(missing).toEqual([])
  })

  it('다크 블록은 있는 이름만 덮어쓴다', () => {
    const unknown = [...darkBlock.keys()].filter((name) => !light.has(name))
    expect(unknown).toEqual([])
  })

  // 라이트 값은 다크 테마를 넣기 전부터 있던 것이라 여기서 재지 않는다
  it('다크 테마에서 글자와 바탕의 대비가 4.5 이상이다', () => {
    const low: string[] = []
    for (const [fg, bg] of TEXT_PAIRS) {
      const a = dark.get(fg)
      const b = dark.get(bg)
      if (!a || !b) throw new Error(`${fg} 또는 ${bg} 값이 없다`)
      const ratio = contrast(a, b)
      if (ratio < 4.5) low.push(`${fg} on ${bg} = ${ratio.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })
})
