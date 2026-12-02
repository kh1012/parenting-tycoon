import { describe, expect, it } from 'vitest'
import { DEVICE_KEY, loadDeviceId } from './device'

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
  }
}

describe('loadDeviceId', () => {
  it('처음에는 무작위 id 를 만들어 저장하고, 다음부터는 같은 값을 돌려준다', () => {
    const storage = memory()
    const first = loadDeviceId(storage)
    expect(first).toMatch(/^[\w-]{8,64}$/)
    expect(storage.map.get(DEVICE_KEY)).toBe(first)
    expect(loadDeviceId(storage)).toBe(first)
  })

  it('기기마다 다른 값이 나온다', () => {
    expect(loadDeviceId(memory())).not.toBe(loadDeviceId(memory()))
  })

  it('저장된 값이 id 형식이 아니면 새로 만든다', () => {
    const storage = memory({ [DEVICE_KEY]: '{"x":1}' })
    const id = loadDeviceId(storage)
    expect(id).toMatch(/^[\w-]{8,64}$/)
    expect(storage.map.get(DEVICE_KEY)).toBe(id)
  })

  it('저장이 막힌 브라우저에서도 id 를 돌려준다', () => {
    const blocked = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    }
    expect(loadDeviceId(blocked)).toMatch(/^[\w-]{8,64}$/)
    expect(loadDeviceId(null)).toMatch(/^[\w-]{8,64}$/)
  })
})
