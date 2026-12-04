import { describe, expect, it } from 'vitest'
import { defaultState } from './store'
import { createSync, type Devices } from './sync'
import type { AppState, GoodsItem } from './types'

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
      return (JSON.parse(hub.file?.text ?? '{}') as { data: AppState }).data
    },
    /** 저장소 파일에 적힌 기기 목록. 없으면 undefined */
    devices(): Devices | undefined {
      return (JSON.parse(hub.file?.text ?? '{}') as { devices?: Devices }).devices
    },
    /** 저장소 파일의 JSON 을 고쳐 다시 넣는다(다른 기기나 옛 버전이 올린 상황을 만든다) */
    edit(recipe: (file: Record<string, unknown>) => void) {
      const file = JSON.parse(hub.file!.text) as Record<string, unknown>
      recipe(file)
      hub.put(`${JSON.stringify(file, null, 2)}\n`)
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

const NOW = '2027-03-05T01:02:03.000Z'
const HOUR = 3_600_000
const DAY = 24 * HOUR
let deviceSeq = 0

/** NOW 에서 ms 만큼 지난(음수면 앞선) 시각 */
function at(ms: number): string {
  return new Date(Date.parse(NOW) + ms).toISOString()
}

/** 기기 한 대: 앱 상태와 동기화 기록(토큰 · 마지막으로 맞춘 상태)을 따로 가진다 */
function device(hub: Hub, initial: Partial<AppState> = {}, saved: string | null = null, id = `dev-${(deviceSeq += 1)}`) {
  const box = {
    id,
    /** 이 기기의 시계 */
    now: NOW,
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
    deviceId: id,
    now: () => new Date(box.now),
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
    // 0.5.0 까지의 앱은 state 키가 없는 파일을 읽지 않는다(용품을 뺀 채 다시 올리지 못한다)
    expect(file).toMatchObject({ app: 'parenting-tycoon', version: 2 })
    expect('state' in file).toBe(false)
    expect('installDismissed' in (file.data as object)).toBe(false)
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
    await a.sync.disconnect()
    expect(a.saved).toBeNull()
    expect(a.sync.status()).toMatchObject({ connected: false, error: null, syncedAt: null, peers: null })
    expect(a.state.checks).toEqual({ x: T1 })

    const gets = hub.gets
    await a.sync.sync()
    expect(hub.gets).toBe(gets)
  })

  it('주고받는 중에 연결을 끊으면 끊은 상태로 남는다', async () => {
    const { hub, a } = await pair()
    a.set({ checks: { x: T1 } })
    let leaving: Promise<void> | undefined
    hub.beforePut = () => {
      leaving = a.sync.disconnect()
    }
    const status = await a.sync.sync()
    expect(status).toMatchObject({ connected: false, error: null, syncedAt: null })
    expect(a.saved).toBeNull()
    // 보내던 올리기가 내 항목을 다시 적어 넣어도, 그 뒤에 빼서 목록에 남지 않는다
    await leaving
    expect(hub.devices()).not.toHaveProperty(a.id)
    expect(hub.state().checks).toEqual({ x: T1 })
  })

  it('받는 중에 연결을 끊고 이 기기 내용을 지워도 지운 내용을 올리지 않는다', async () => {
    const { hub, a } = await pair()
    a.set({ checks: { x: T1 } })
    await a.sync.sync()
    const puts = hub.puts
    let leaving: Promise<void> | undefined
    hub.beforeGet = () => {
      leaving = a.sync.disconnect()
      a.state = defaultState()
    }
    await a.sync.sync()
    await leaving
    // 올라간 것은 기기 목록에서 이 기기를 뺀 것 하나뿐이고, 내용은 그대로다
    expect(hub.puts).toBe(puts + 1)
    expect(hub.devices()).not.toHaveProperty(a.id)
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

    const reopened = device(hub, a.state, a.saved, a.id)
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

describe('연결 인원', () => {
  async function pair() {
    const hub = fakeGitHub()
    const a = device(hub)
    const b = device(hub)
    await a.sync.connect('good-token')
    await b.sync.connect('good-token')
    await a.sync.sync()
    return { hub, a, b }
  }

  it('연결하면 저장소의 기기 목록에 이 기기를 적고, 연결한 기기 수를 알려 준다', async () => {
    const hub = fakeGitHub()
    const a = device(hub)
    const b = device(hub)
    expect(a.sync.status().peers).toBeNull()

    expect((await a.sync.connect('good-token')).peers).toBe(1)
    expect(hub.devices()).toEqual({ [a.id]: { seenAt: NOW } })

    expect((await b.sync.connect('good-token')).peers).toBe(2)
    expect(hub.devices()).toEqual({ [a.id]: { seenAt: NOW }, [b.id]: { seenAt: NOW } })

    expect((await a.sync.sync()).peers).toBe(2)
  })

  it('기기 목록은 백업 파일 구조의 data 밖에 두고 앱 내용에는 섞지 않는다', async () => {
    const { hub, a } = await pair()
    const file = JSON.parse(hub.file!.text) as { data: Record<string, unknown> }
    expect('devices' in file.data).toBe(false)
    expect(JSON.stringify(a.state)).not.toContain(a.id)
  })

  it('다녀간 지 20시간이 안 됐으면 다시 적으려고 올리지 않는다', async () => {
    const { hub, a } = await pair()
    const puts = hub.puts
    a.now = at(19 * HOUR)
    expect((await a.sync.sync()).peers).toBe(2)
    expect(hub.puts).toBe(puts)
  })

  it('20시간이 지나면 바뀐 내용이 없어도 한 번 올려 다녀간 시각을 다시 적는다', async () => {
    const { hub, a, b } = await pair()
    const puts = hub.puts
    a.now = at(21 * HOUR)
    await a.sync.sync()
    expect(hub.puts).toBe(puts + 1)
    expect(hub.devices()).toEqual({ [a.id]: { seenAt: at(21 * HOUR) }, [b.id]: { seenAt: NOW } })

    await a.sync.sync()
    expect(hub.puts).toBe(puts + 1)
  })

  it('한 기기가 다시 적은 것을 받은 다른 기기는 따라 올리지 않는다', async () => {
    const { hub, a, b } = await pair()
    a.now = at(21 * HOUR)
    b.now = at(2 * HOUR)
    await a.sync.sync()
    const puts = hub.puts
    for (let round = 0; round < 3; round += 1) {
      await b.sync.sync()
      await a.sync.sync()
    }
    expect(hub.puts).toBe(puts)
    expect(b.sync.status().peers).toBe(2)
  })

  it('둘 다 20시간이 지났으면 한 번씩만 올리고 멈춘다', async () => {
    const { hub, a, b } = await pair()
    const puts = hub.puts
    a.now = at(21 * HOUR)
    b.now = at(21 * HOUR)
    for (let round = 0; round < 3; round += 1) {
      await a.sync.sync()
      await b.sync.sync()
    }
    expect(hub.puts).toBe(puts + 2)
  })

  it('내용을 올릴 때는 다녀간 시각도 함께 다시 적는다', async () => {
    const { hub, a } = await pair()
    a.now = at(3 * HOUR)
    a.set({ checks: { x: T1 } })
    await a.sync.sync()
    expect(hub.devices()?.[a.id]).toEqual({ seenAt: at(3 * HOUR) })
  })

  it('14일 넘게 다녀가지 않은 기기는 세지 않는다', async () => {
    const { hub, a, b } = await pair()
    a.now = at(14 * DAY + HOUR)
    const status = await a.sync.sync()
    expect(status.peers).toBe(1)
    // 세지 않을 뿐 목록에서 지우지는 않는다
    expect(hub.devices()).toHaveProperty(b.id)
  })

  it('60일 넘게 안 보인 기기는 다른 일로 올릴 때 목록에서 지우고, 지우려고 따로 올리지는 않는다', async () => {
    const { hub, a, b } = await pair()
    hub.edit((file) => {
      ;(file.devices as Devices).gone = { seenAt: at(-61 * DAY) }
    })
    await a.sync.sync()
    const puts = hub.puts
    await a.sync.sync()
    expect(hub.puts).toBe(puts)
    expect(hub.devices()).toHaveProperty('gone')

    a.set({ checks: { x: T1 } })
    await a.sync.sync()
    expect(Object.keys(hub.devices()!).sort()).toEqual([a.id, b.id].sort())
  })

  it('형식이 틀린 기기 항목은 읽지 않는다', async () => {
    const { hub, a } = await pair()
    hub.edit((file) => {
      Object.assign(file.devices as object, { broken: 'x', empty: {}, bad: { seenAt: '언젠가' } })
    })
    expect((await a.sync.sync()).peers).toBe(2)
  })

  it('옛 버전 기기가 기기 목록 없이 올리면 다음에 맞출 때 다시 적고, 서로 번갈아 올리지 않는다', async () => {
    const { hub, a, b } = await pair()
    // 0.4.0 은 state 가 바뀔 때만 올리고, 올릴 때 devices 를 넣지 않는다
    hub.edit((file) => {
      delete file.devices
      ;(file.data as AppState).quickMemo = '옛 버전에서 쓴 글'
    })
    expect(hub.devices()).toBeUndefined()

    expect((await a.sync.sync()).peers).toBe(1)
    expect(a.state.quickMemo).toBe('옛 버전에서 쓴 글')
    expect(hub.devices()).toEqual({ [a.id]: { seenAt: NOW } })

    expect((await b.sync.sync()).peers).toBe(2)
    expect((await a.sync.sync()).peers).toBe(2)
    const puts = hub.puts
    await b.sync.sync()
    await a.sync.sync()
    expect(hub.puts).toBe(puts)
    expect(hub.state().quickMemo).toBe('옛 버전에서 쓴 글')
  })

  it('0.4.0 에서 저장한 기록으로 이어 갈 때는 304 로 끝내지 않고 받아서 다른 기기의 항목을 지우지 않는다', async () => {
    const hub = fakeGitHub()
    const a = device(hub)
    await a.sync.connect('good-token')
    // 0.4.0 의 기록에는 devices 가 없다. 그때 받은 파일(sha · ETag)은 지금 저장소의 것과 같다
    const old = JSON.stringify({
      token: 'good-token',
      base: a.state,
      sha: hub.file!.sha,
      etag: `"etag-${hub.file!.sha}"`,
      syncedAt: T1,
    })
    const b = device(hub, {}, old)
    expect(b.sync.status()).toMatchObject({ connected: true, peers: null })

    expect((await b.sync.sync()).peers).toBe(2)
    expect(hub.notModified).toBe(0)
    expect(hub.devices()).toEqual({ [a.id]: { seenAt: NOW }, [b.id]: { seenAt: NOW } })
  })

  it('앱을 다시 열면 저장해 둔 기기 목록으로 바로 수를 알려 준다', async () => {
    const { hub, a } = await pair()
    const reopened = device(hub, a.state, a.saved, a.id)
    expect(reopened.sync.status().peers).toBe(2)
  })

  it('연결을 끊으면 저장소의 기기 목록에서 이 기기만 빠지고 나머지 글은 그대로다', async () => {
    const { hub, a, b } = await pair()
    a.set({ checks: { x: T1 } })
    await a.sync.sync()
    // 이 버전이 모르는 값이 들어 있어도 지우지 않는다
    hub.edit((file) => {
      file.later = { kept: true }
      ;(file.data as Record<string, unknown>).later = ['kept']
    })

    const leaving = a.sync.disconnect()
    a.state = defaultState()
    await leaving

    const file = JSON.parse(hub.file!.text) as Record<string, unknown>
    expect(file.devices).toEqual({ [b.id]: { seenAt: NOW } })
    expect(file.later).toEqual({ kept: true })
    expect((file.data as Record<string, unknown>).later).toEqual(['kept'])
    expect(hub.state().checks).toEqual({ x: T1 })

    expect((await b.sync.sync()).peers).toBe(1)
    expect(b.state.checks).toEqual({ x: T1 })
  })

  it('끊을 때 다른 기기가 먼저 올려 409 가 나면 다시 받아서 뺀다', async () => {
    const { hub, a, b } = await pair()
    hub.beforePut = async () => {
      b.set({ checks: { y: T2 } })
      await b.sync.sync()
    }
    await a.sync.disconnect()
    expect(Object.keys(hub.devices()!)).toEqual([b.id])
    expect(hub.state().checks).toEqual({ y: T2 })
  })

  it('끊을 때 인터넷이 없거나 토큰이 막혔어도 이 기기의 연결은 끊긴다', async () => {
    const { hub, a } = await pair()
    hub.offline = true
    await expect(a.sync.disconnect()).resolves.toBeUndefined()
    expect(a.sync.status()).toMatchObject({ connected: false, error: null, peers: null })

    hub.offline = false
    const { hub: hub2, a: a2 } = await pair()
    hub2.token = 'rotated'
    await expect(a2.sync.disconnect()).resolves.toBeUndefined()
    expect(hub2.devices()).toHaveProperty(a2.id)
  })

  it('끊자마자 다시 연결하면 방금 적은 항목을 빼지 않는다', async () => {
    const { hub, a } = await pair()
    const leaving = a.sync.disconnect()
    const status = await a.sync.connect('good-token')
    await leaving
    expect(status).toMatchObject({ connected: true, error: null, peers: 2 })
    expect(hub.devices()).toHaveProperty(a.id)
  })

  it('연결하지 않은 기기에서 끊기를 불러도 아무것도 보내지 않는다', async () => {
    const hub = fakeGitHub()
    const a = device(hub)
    await a.sync.disconnect()
    expect(hub.gets).toBe(0)
  })
})

/** 0.5.0 까지의 앱이 올리던 형식으로 바꾼다: version 1, 내용은 state 키, 용품 없음 */
function toV1(file: Record<string, unknown>): void {
  const state = { ...(file.data as Record<string, unknown>) }
  delete state.goods
  delete file.data
  file.version = 1
  file.state = state
}

function goods(id: string, patch: Partial<GoodsItem> = {}): GoodsItem {
  return { id, group: '식사', name: id, note: '', price: null, boughtAt: null, createdAt: T1, ...patch }
}

describe('용품과 옛 형식 파일', () => {
  it('한 기기에서 더한 용품, 넣은 가격, 구매 표시가 다른 기기에 보인다', async () => {
    const hub = fakeGitHub()
    const a = device(hub)
    const b = device(hub)
    await a.sync.connect('good-token')
    await b.sync.connect('good-token')

    a.set({ goods: [goods('g-1'), goods('g-2', { createdAt: T2 })] })
    await a.sync.sync()
    await b.sync.sync()
    expect(b.state.goods.map((item) => item.id)).toEqual(['g-1', 'g-2'])

    b.set({ goods: [goods('g-1', { price: 0 }), goods('g-2', { createdAt: T2, boughtAt: T2 })] })
    a.set({ goods: [...a.state.goods, goods('g-3', { createdAt: at(HOUR), price: 38_000 })] })
    await b.sync.sync()
    await a.sync.sync()
    await b.sync.sync()
    const expected = [goods('g-1', { price: 0 }), goods('g-2', { createdAt: T2, boughtAt: T2 }), goods('g-3', { createdAt: at(HOUR), price: 38_000 })]
    expect(a.state.goods).toEqual(expected)
    expect(b.state.goods).toEqual(expected)
    expect(hub.state().goods).toEqual(expected)
  })

  it('옛 형식 파일을 받으면 내용을 그대로 읽고 새 형식으로 한 번 다시 올린다', async () => {
    const hub = fakeGitHub()
    const old = device(hub, { checks: { x: T1 }, quickMemo: '옛 버전에서 쓴 글' })
    await old.sync.connect('good-token')
    hub.edit(toV1)
    expect(JSON.parse(hub.file!.text)).toMatchObject({ version: 1 })

    const a = device(hub)
    expect(await a.sync.connect('good-token')).toMatchObject({ connected: true, error: null })
    expect(a.state.checks).toEqual({ x: T1 })
    expect(a.state.quickMemo).toBe('옛 버전에서 쓴 글')
    const file = JSON.parse(hub.file!.text) as Record<string, unknown>
    expect(file).toMatchObject({ version: 2 })
    expect('state' in file).toBe(false)
    expect(hub.state().goods).toEqual([])

    const puts = hub.puts
    await a.sync.sync()
    expect(hub.puts).toBe(puts)
  })

  it('옛 형식 파일로 되돌아가 있어도 이 기기의 용품은 지워지지 않고 다시 올라간다', async () => {
    const hub = fakeGitHub()
    const a = device(hub, { goods: [goods('g-1', { price: 12_900 })] })
    await a.sync.connect('good-token')
    hub.edit((file) => {
      toV1(file)
      ;(file.state as AppState).quickMemo = '옛 파일의 글'
    })

    await a.sync.sync()
    expect(a.state.goods).toEqual([goods('g-1', { price: 12_900 })])
    expect(a.state.quickMemo).toBe('옛 파일의 글')
    expect(JSON.parse(hub.file!.text)).toMatchObject({ version: 2 })
    expect(hub.state().goods).toEqual([goods('g-1', { price: 12_900 })])
  })

  it('0.5.0 에서 연결해 둔 기기가 업데이트한 뒤 처음 맞추면 용품을 받고, 먼저 올린 기기의 용품은 남는다', async () => {
    const hub = fakeGitHub()
    // 0.5.0 때: 기기 b 가 연결해 옛 형식 파일을 올려 둔 상태. b 에 저장된 기록에는 용품이 없다
    const before = device(hub, { checks: { x: T1 } }, null, 'dev-b')
    await before.sync.connect('good-token')
    hub.edit(toV1)
    const record = JSON.parse(before.saved!) as { base: Record<string, unknown>; sha: string; etag: string | null }
    delete record.base.goods
    record.sha = hub.file!.sha
    record.etag = `"etag-${hub.file!.sha}"`
    const stateB = { ...before.state } as Partial<AppState>
    delete stateB.goods

    // 기기 a 가 먼저 업데이트해 용품을 올린다
    const a = device(hub, { goods: [goods('g-1', { price: 680_000, boughtAt: T2 })] })
    await a.sync.connect('good-token')
    expect(hub.state().goods).toHaveLength(1)

    // 기기 b 가 업데이트한다. 저장된 상태와 기록은 0.5.0 이 쓴 그대로다
    const b = device(hub, stateB, JSON.stringify(record), 'dev-b')
    expect(await b.sync.sync()).toMatchObject({ connected: true, error: null })
    expect(b.state.goods).toEqual([goods('g-1', { price: 680_000, boughtAt: T2 })])
    expect(b.state.checks).toEqual({ x: T1 })

    await a.sync.sync()
    expect(a.state.goods).toEqual([goods('g-1', { price: 680_000, boughtAt: T2 })])
    expect(hub.state().goods).toEqual([goods('g-1', { price: 680_000, boughtAt: T2 })])
  })

  it('저장소 파일이 이 앱보다 새 형식이면 outdated 오류로 끝나고 덮어쓰지 않는다', async () => {
    const hub = fakeGitHub()
    const a = device(hub)
    await a.sync.connect('good-token')
    hub.edit((file) => {
      file.version = 3
    })
    const text = hub.file!.text
    a.set({ checks: { x: T1 } })

    expect(await a.sync.sync()).toMatchObject({ connected: true, error: 'outdated' })
    expect(hub.file!.text).toBe(text)
    expect(a.state.checks).toEqual({ x: T1 })

    const fresh = device(hub)
    expect(await fresh.sync.connect('good-token')).toMatchObject({ connected: false, error: 'outdated' })
    expect(hub.file!.text).toBe(text)
  })
})
