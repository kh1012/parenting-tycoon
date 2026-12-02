import { describe, expect, it } from 'vitest'
import { defaultState } from './store'
import { createSync } from './sync'
import type { AppState } from './types'

const REPO = 'someone/app-data'
const FILE_URL = `https://api.github.com/repos/${REPO}/contents/state.json`
const T1 = '2027-03-01T00:00:00.000Z'
const T2 = '2027-03-02T00:00:00.000Z'

function encode(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)))
}

function decode(base64: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0)))
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
}

/** GitHub Contents API 의 동작 가운데 앱이 쓰는 것만 흉내 낸다: 토큰 확인, sha 가 다르면 409, ETag 가 같으면 304 */
function fakeGitHub(token = 'good-token') {
  const hub = {
    token,
    /** 토큰이 저장소를 볼 수 있는지 */
    repoVisible: true,
    offline: false,
    file: null as { text: string; sha: string } | null,
    seq: 0,
    gets: 0,
    puts: 0,
    notModified: 0,
    /** 다음 PUT 을 처리하기 직전에 한 번 부른다(그 사이 다른 기기가 올리는 상황을 만든다) */
    beforePut: null as (() => void | Promise<void>) | null,
    /** 다음 GET 을 처리하기 직전에 한 번 부른다(받는 중에 생기는 일을 만든다) */
    beforeGet: null as (() => void) | null,
    put(text: string) {
      hub.seq += 1
      hub.file = { text, sha: `sha-${hub.seq}` }
    },
    state(): AppState & { installDismissed?: boolean } {
      return (JSON.parse(hub.file?.text ?? '{}') as { state: AppState }).state
    },
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (hub.offline) throw new TypeError('Failed to fetch')
      const url = String(input)
      const method = init?.method ?? 'GET'
      const headers = new Headers(init?.headers)
      if (headers.get('authorization') !== `Bearer ${hub.token}`) return json(401, { message: 'Bad credentials' })
      if (!hub.repoVisible) return json(404, { message: 'Not Found' })
      if (url === `https://api.github.com/repos/${REPO}`) return json(200, { full_name: REPO })
      if (url !== FILE_URL) return json(404, { message: 'Not Found' })

      if (method === 'GET') {
        hub.gets += 1
        if (hub.beforeGet) {
          const hook = hub.beforeGet
          hub.beforeGet = null
          hook()
        }
        if (!hub.file) return json(404, { message: 'Not Found' })
        const etag = `"etag-${hub.file.sha}"`
        if (headers.get('if-none-match') === etag) {
          hub.notModified += 1
          return new Response(null, { status: 304 })
        }
        // GitHub 은 base64 를 60자마다 줄바꿈해서 준다
        const content = encode(hub.file.text).replace(/(.{60})/g, '$1\n')
        return json(200, { sha: hub.file.sha, encoding: 'base64', content }, { etag })
      }

      if (method === 'PUT') {
        if (hub.beforePut) {
          const hook = hub.beforePut
          hub.beforePut = null
          await hook()
        }
        const body = JSON.parse(String(init?.body)) as { content: string; sha?: string; message: string }
        if (hub.file && body.sha !== hub.file.sha) return json(409, { message: 'does not match' })
        const created = !hub.file
        hub.put(decode(body.content))
        hub.puts += 1
        return json(created ? 201 : 200, { content: { sha: hub.file!.sha } })
      }
      return json(405, {})
    }) as typeof fetch,
  }
  return hub
}

type Hub = ReturnType<typeof fakeGitHub>

/** 기기 한 대: 앱 상태와 동기화 기록(토큰 · 마지막으로 맞춘 상태)을 따로 가진다 */
function device(hub: Hub, initial: Partial<AppState> = {}, saved: string | null = null) {
  const box = {
    state: { ...defaultState(), ...initial } as AppState,
    saved,
    /** 받은 내용을 이 기기에 적용하는 순간마다 "올릴 것이 있는지"를 적어 둔다 */
    dirtyOnReplace: [] as boolean[],
    set(patch: Partial<AppState>) {
      box.state = { ...box.state, ...patch }
    },
  }
  const sync = createSync({
    fetch: (input, init) => hub.fetch(input, init),
    repo: REPO,
    now: () => new Date('2027-03-05T01:02:03.000Z'),
    storage: {
      read: () => box.saved,
      write: (text) => {
        box.saved = text
      },
    },
    getState: () => box.state,
    replaceState: (next) => {
      box.state = next
      box.dirtyOnReplace.push(sync.dirty())
    },
  })
  return Object.assign(box, { sync })
}

describe('처음 연결', () => {
  it('저장소에 파일이 없으면 이 기기 내용으로 만든다', async () => {
    const hub = fakeGitHub()
    const a = device(hub, { checks: { x: T1 }, quickMemo: '한글 메모 🍼' })
    const status = await a.sync.connect('good-token')
    expect(status).toMatchObject({ connected: true, error: null, syncedAt: '2027-03-05T01:02:03.000Z' })
    expect(hub.state().checks).toEqual({ x: T1 })
    expect(hub.state().quickMemo).toBe('한글 메모 🍼')
  })

  it('저장소 파일은 백업과 같은 구조이고 기기마다 다른 값은 넣지 않는다', async () => {
    const hub = fakeGitHub()
    const a = device(hub, { installDismissed: true })
    await a.sync.connect('good-token')
    const file = JSON.parse(hub.file!.text) as Record<string, unknown>
    expect(file).toMatchObject({ app: 'parenting-tycoon', version: 1 })
    expect('installDismissed' in (file.state as object)).toBe(false)
    expect(hub.file!.text).not.toContain('good-token')
  })

  it('파일이 있으면 두 기기 내용을 모으고 겹치면 저장소 값이 남는다', async () => {
    const hub = fakeGitHub()
    const a = device(hub, { checks: { x: T1 }, quickMemo: '먼저 쓴 글' })
    const b = device(hub, { checks: { y: T2 }, quickMemo: '나중 기기 글', installDismissed: true })
    await a.sync.connect('good-token')
    await b.sync.connect('good-token')
    expect(b.state.checks).toEqual({ x: T1, y: T2 })
    expect(b.state.quickMemo).toBe('먼저 쓴 글')
    expect(b.state.installDismissed).toBe(true)
    expect(hub.state().checks).toEqual({ x: T1, y: T2 })

    await a.sync.sync()
    expect(a.state.checks).toEqual({ x: T1, y: T2 })
  })

  it('토큰이 틀리면 연결하지 않고 이 기기 내용은 그대로다', async () => {
    const hub = fakeGitHub()
    const a = device(hub, { checks: { x: T1 } })
    const status = await a.sync.connect('wrong-token')
    expect(status).toMatchObject({ connected: false, error: 'auth' })
    expect(a.saved).toBeNull()
    expect(a.state.checks).toEqual({ x: T1 })
    expect(hub.file).toBeNull()
  })

  it('토큰이 저장소를 볼 수 없으면 repo 오류다', async () => {
    const hub = fakeGitHub()
    hub.repoVisible = false
    const a = device(hub)
    expect(await a.sync.connect('good-token')).toMatchObject({ connected: false, error: 'repo' })
    expect(hub.puts).toBe(0)
  })

  it('저장소 파일이 이 앱의 것이 아니면 덮어쓰지 않는다', async () => {
    const hub = fakeGitHub()
    hub.put('{"hello":"world"}')
    const a = device(hub, { checks: { x: T1 } })
    expect(await a.sync.connect('good-token')).toMatchObject({ connected: false, error: 'unknown' })
    expect(hub.file!.text).toBe('{"hello":"world"}')
  })

  it('앞뒤 공백이 붙은 토큰도 받는다', async () => {
    const hub = fakeGitHub()
    const a = device(hub)
    expect(await a.sync.connect('  good-token\n')).toMatchObject({ connected: true, error: null })
  })
})

describe('연결한 뒤 주고받기', () => {
  async function pair() {
    const hub = fakeGitHub()
    const a = device(hub)
    const b = device(hub)
    await a.sync.connect('good-token')
    await b.sync.connect('good-token')
    return { hub, a, b }
  }

  it('한 기기에서 한 체크와 푼 체크가 다른 기기에 보인다', async () => {
    const { a, b } = await pair()
    a.set({ checks: { x: T1 } })
    await a.sync.sync()
    await b.sync.sync()
    expect(b.state.checks).toEqual({ x: T1 })

    b.set({ checks: {} })
    await b.sync.sync()
    await a.sync.sync()
    expect(a.state.checks).toEqual({})
  })

  it('두 기기가 서로 다른 항목을 고치면 둘 다 남는다', async () => {
    const { hub, a, b } = await pair()
    a.set({ checks: { x: T1 } })
    b.set({ notes: { y: '서류 챙김' } })
    await a.sync.sync()
    await b.sync.sync()
    await a.sync.sync()
    for (const state of [a.state, b.state, hub.state()]) {
      expect(state.checks).toEqual({ x: T1 })
      expect(state.notes).toEqual({ y: '서류 챙김' })
    }
  })

  it('같은 항목을 둘 다 고치면 나중에 올린 쪽 값이 남는다', async () => {
    const { a, b } = await pair()
    a.set({ quickMemo: '먼저 올린 글' })
    b.set({ quickMemo: '나중에 올린 글' })
    await a.sync.sync()
    await b.sync.sync()
    await a.sync.sync()
    expect(a.state.quickMemo).toBe('나중에 올린 글')
    expect(b.state.quickMemo).toBe('나중에 올린 글')
  })

  it('바뀐 것이 없으면 올리지 않고 304 로 끝난다', async () => {
    const { hub, a } = await pair()
    await a.sync.sync()
    const puts = hub.puts
    const notModified = hub.notModified
    await a.sync.sync()
    expect(hub.puts).toBe(puts)
    expect(hub.notModified).toBe(notModified + 1)
    expect(a.sync.dirty()).toBe(false)
  })

  it('받고 올리는 사이 다른 기기가 올려 409 가 나면 다시 받아 합친다', async () => {
    const { hub, a, b } = await pair()
    a.set({ checks: { x: T1 } })
    b.set({ checks: { y: T2 } })
    hub.beforePut = async () => {
      await b.sync.sync()
    }
    const status = await a.sync.sync()
    expect(status.error).toBeNull()
    expect(a.state.checks).toEqual({ x: T1, y: T2 })
    expect(hub.state().checks).toEqual({ x: T1, y: T2 })
  })

  it('올리는 동안 이 기기에서 고친 것은 남고 다음에 올라간다', async () => {
    const { hub, a } = await pair()
    a.set({ checks: { x: T1 } })
    hub.beforePut = () => a.set({ notes: { x: '올리는 중에 쓴 메모' } })
    await a.sync.sync()
    expect(a.state.checks).toEqual({ x: T1 })
    expect(a.state.notes).toEqual({ x: '올리는 중에 쓴 메모' })
    expect(a.sync.dirty()).toBe(true)

    await a.sync.sync()
    expect(hub.state().notes).toEqual({ x: '올리는 중에 쓴 메모' })
    expect(a.sync.dirty()).toBe(false)
  })

  it('동시에 두 번 불러도 한 번만 주고받는다', async () => {
    const { hub, a } = await pair()
    const gets = hub.gets
    await Promise.all([a.sync.sync(), a.sync.sync()])
    expect(hub.gets).toBe(gets + 1)
  })

  it('오프라인이면 이 기기 내용을 그대로 두고 연결되면 올린다', async () => {
    const { hub, a } = await pair()
    a.set({ checks: { x: T1 } })
    hub.offline = true
    expect(await a.sync.sync()).toMatchObject({ connected: true, error: 'offline' })
    expect(a.state.checks).toEqual({ x: T1 })

    hub.offline = false
    expect(await a.sync.sync()).toMatchObject({ connected: true, error: null })
    expect(hub.state().checks).toEqual({ x: T1 })
  })

  it('토큰이 만료되면 연결은 남고, 새 토큰을 넣으면 밀린 고침이 합쳐져 올라간다', async () => {
    const { hub, a, b } = await pair()
    hub.token = 'new-token'
    a.set({ checks: { x: T1 } })
    expect(await a.sync.sync()).toMatchObject({ connected: true, error: 'auth' })

    await b.sync.connect('new-token')
    b.set({ checks: { y: T2 } })
    await b.sync.sync()

    expect(await a.sync.connect('new-token')).toMatchObject({ connected: true, error: null })
    expect(a.state.checks).toEqual({ x: T1, y: T2 })
    expect(hub.state().checks).toEqual({ x: T1, y: T2 })
  })

  it('새 토큰이 틀리면 앞의 연결을 그대로 둔다', async () => {
    const { a } = await pair()
    const saved = a.saved
    expect(await a.sync.connect('wrong-token')).toMatchObject({ connected: true, error: 'auth' })
    expect(a.saved).toBe(saved)
  })

  it('연결을 끊으면 토큰을 지우고 이 기기 내용은 남는다', async () => {
    const { hub, a } = await pair()
    a.set({ checks: { x: T1 } })
    await a.sync.sync()
    a.sync.disconnect()
    expect(a.saved).toBeNull()
    expect(a.sync.status()).toMatchObject({ connected: false, error: null, syncedAt: null })
    expect(a.state.checks).toEqual({ x: T1 })

    const gets = hub.gets
    await a.sync.sync()
    expect(hub.gets).toBe(gets)
  })

  it('주고받는 중에 연결을 끊으면 끊은 상태로 남는다', async () => {
    const { hub, a } = await pair()
    a.set({ checks: { x: T1 } })
    hub.beforePut = () => a.sync.disconnect()
    const status = await a.sync.sync()
    expect(status).toMatchObject({ connected: false, error: null, syncedAt: null })
    expect(a.saved).toBeNull()
  })

  it('받는 중에 연결을 끊고 이 기기 내용을 지워도 지운 내용을 올리지 않는다', async () => {
    const { hub, a } = await pair()
    a.set({ checks: { x: T1 } })
    await a.sync.sync()
    const puts = hub.puts
    hub.beforeGet = () => {
      a.sync.disconnect()
      a.state = defaultState()
    }
    await a.sync.sync()
    expect(hub.puts).toBe(puts)
    expect(hub.state().checks).toEqual({ x: T1 })
    expect(a.state.checks).toEqual({})
    expect(a.sync.status()).toMatchObject({ connected: false, busy: false, error: null })
  })

  it('받은 내용을 이 기기에 적용하는 순간에는 올릴 것이 없다', async () => {
    const { a, b } = await pair()
    b.set({ checks: { y: T2 } })
    await b.sync.sync()
    await a.sync.sync()
    expect(a.state.checks).toEqual({ y: T2 })
    expect(a.dirtyOnReplace).toEqual([false])
  })

  it('앱을 다시 열어도 저장해 둔 기록으로 이어서 맞춘다', async () => {
    const { hub, a, b } = await pair()
    b.set({ checks: { y: T2 } })
    await b.sync.sync()

    const reopened = device(hub, a.state, a.saved)
    reopened.set({ checks: { x: T1 } })
    expect(reopened.sync.status().connected).toBe(true)
    await reopened.sync.sync()
    expect(reopened.state.checks).toEqual({ x: T1, y: T2 })
  })

  it('상태가 바뀔 때마다 구독한 쪽에 알린다', async () => {
    const { a } = await pair()
    const seen: boolean[] = []
    const stop = a.sync.subscribe(() => seen.push(a.sync.status().busy))
    await a.sync.sync()
    stop()
    expect(seen[0]).toBe(true)
    expect(seen.at(-1)).toBe(false)
  })
})
