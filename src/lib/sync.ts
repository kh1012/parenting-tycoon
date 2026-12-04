import { APP_ID, FILE_VERSION, NewerFileError, readFile } from './backup'
import { merge, sameShared } from './merge'
import { defaultState, normalize } from './store'
import type { AppState } from './types'

/**
 * auth: 토큰이 틀렸거나 만료됐거나 쓰기 권한이 없다
 * repo: 토큰이 데이터 저장소를 볼 수 없다
 * offline: 인터넷에 닿지 않았다
 * outdated: 저장소 파일이 이 앱보다 새 버전의 형식이다. 앱을 업데이트해야 한다
 * unknown: 그 밖(저장소 파일이 이 앱의 것이 아님, GitHub 오류 등)
 */
export type SyncError = 'auth' | 'repo' | 'offline' | 'outdated' | 'unknown'

export interface SyncStatus {
  /** 토큰이 들어가 있는지 */
  connected: boolean
  /** 지금 주고받는 중인지 */
  busy: boolean
  /** 마지막으로 주고받았을 때의 실패 원인. 성공했으면 null */
  error: SyncError | null
  /** 마지막으로 맞춘 시각(ISO) */
  syncedAt: string | null
  /** 연결 인원: 최근 14일 안에 다녀간 기기 수(이 기기 포함). 연결하지 않았거나 아직 기기 목록을 받지 못했으면 null */
  peers: number | null
}

/**
 * 데이터 저장소에 연결한 기기들. 기기 id → 마지막으로 다녀간 시각(ISO).
 * 저장소 파일에서 state 옆(devices)에 둔다. 앱 내용이 아니라서 백업 · 합치기(merge.ts)와 상관없다.
 */
export type Devices = Record<string, { seenAt: string }>

export interface SyncDeps {
  fetch: typeof fetch
  /** 데이터 저장소. "소유자/이름" */
  repo: string
  /** 저장소 안의 파일 경로. 기본 state.json */
  path?: string
  /** 이 기기를 가리키는 무작위 id(device.ts) */
  deviceId: string
  now: () => Date
  /** 토큰과 마지막으로 맞춘 상태를 이 기기에 두는 자리. null 을 쓰면 지운다 */
  storage: { read: () => string | null; write: (text: string | null) => void }
  getState: () => AppState
  replaceState: (next: AppState) => void
}

/** 이 기기에 저장하는 동기화 기록 */
interface Saved {
  token: string
  /** 마지막으로 맞춘 상태. 그 뒤 이 기기와 저장소가 각각 무엇을 바꿨는지 가르는 기준이다 */
  base: AppState | null
  /** 그때 저장소 파일의 sha. 올릴 때 함께 보내 그 사이 다른 기기가 올렸는지 GitHub 이 확인한다 */
  sha: string | null
  /** 그때 받은 ETag. 다음에 받을 때 보내 바뀐 것이 없으면 304 로 끝낸다 */
  etag: string | null
  syncedAt: string | null
  /** 그때 저장소 파일의 기기 목록. 기기 목록이 생기기 전(0.4.0)에 저장한 기록이면 null */
  devices: Devices | null
}

type Remote =
  /** legacy: 용품이 없는 옛 형식(0.5.0 까지가 올린 파일) */
  | { kind: 'file'; state: AppState; legacy: boolean; devices: Devices; sha: string; etag: string | null }
  | { kind: 'unchanged' }
  | { kind: 'missing' }

class SyncFailure extends Error {
  readonly kind: SyncError
  constructor(kind: SyncError) {
    super(kind)
    this.kind = kind
  }
}

/** 받고 올리는 사이 다른 기기가 올려 sha 가 어긋났을 때 다시 해 보는 횟수 */
const MAX_TRIES = 4

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
/** 이 기기의 다녀간 시각이 이보다 오래되면, 바뀐 내용이 없어도 한 번 올려 다시 적는다 */
const SEEN_REFRESH_MS = 20 * HOUR_MS
/** 이 기간 안에 다녀간 기기만 연결 인원으로 센다. 끊지 않고 앱을 지운 기기는 이만큼 지나면 세지 않는다 */
const PEER_ACTIVE_MS = 14 * DAY_MS
/** 이보다 오래 안 보인 기기는 다른 일로 올릴 때 목록에서 지운다 */
const DEVICE_KEEP_MS = 60 * DAY_MS

function toBase64(text: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function fromBase64(base64: string): string {
  const binary = atob(base64.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(binary, (ch) => ch.charCodeAt(0)))
}

/** 저장소에 올리는 글. 백업 파일과 같은 구조라 설정의 불러오기로도 읽힌다. 기기마다 다른 값은 뺀다 */
function encodeFile(state: AppState, devices: Devices, now: Date): string {
  const shared: Partial<AppState> = { ...state }
  delete shared.installDismissed
  return `${JSON.stringify({ app: APP_ID, version: FILE_VERSION, updatedAt: now.toISOString(), data: shared, devices }, null, 2)}\n`
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 기기 목록을 느슨하게 읽는다. 없거나(0.4.0 이 올린 파일) 형식이 틀린 항목은 버린다 */
function readDevices(value: unknown): Devices {
  const out: Devices = {}
  if (!isRecord(value)) return out
  for (const [id, entry] of Object.entries(value)) {
    const seenAt = isRecord(entry) ? entry.seenAt : null
    if (typeof seenAt === 'string' && !Number.isNaN(Date.parse(seenAt))) out[id] = { seenAt }
  }
  return out
}

/** seenAt 뒤로 지난 시간(ms) */
function since(seenAt: string, now: Date): number {
  return now.getTime() - Date.parse(seenAt)
}

function countActive(devices: Devices, now: Date): number {
  return Object.values(devices).filter((entry) => since(entry.seenAt, now) <= PEER_ACTIVE_MS).length
}

/** 이 기기의 다녀간 시각을 지금으로 적고, 오래 안 보인 기기를 지운 새 목록 */
function touch(devices: Devices, id: string, now: Date): Devices {
  const next: Devices = {}
  for (const [key, entry] of Object.entries(devices)) {
    if (since(entry.seenAt, now) <= DEVICE_KEEP_MS) next[key] = entry
  }
  next[id] = { seenAt: now.toISOString() }
  return next
}

function readSaved(raw: string | null): Saved | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as Record<string, unknown> | null
    const token = text(data?.token)
    if (!data || !token) return null
    return {
      token,
      base: typeof data.base === 'object' && data.base !== null ? normalize(data.base) : null,
      sha: text(data.sha),
      etag: text(data.etag),
      syncedAt: text(data.syncedAt),
      devices: isRecord(data.devices) ? readDevices(data.devices) : null,
    }
  } catch {
    return null
  }
}

export type SyncEngine = ReturnType<typeof createSync>

/**
 * 비공개 데이터 저장소의 파일 하나를 GitHub Contents API 로 읽고 써서 두 기기의 내용을 맞춘다.
 * 언제 부를지(고친 뒤, 화면으로 돌아올 때 등)는 autosync.ts 가 정한다.
 */
export function createSync(deps: SyncDeps) {
  const api = `https://api.github.com/repos/${deps.repo}`
  const fileUrl = `${api}/contents/${deps.path ?? 'state.json'}`

  let saved = readSaved(deps.storage.read())
  let busy = false
  let error: SyncError | null = null
  let running: Promise<SyncStatus> | null = null
  /** 연결을 끊으면 올린다. 끊기 전에 시작한 주고받기의 결과를 버리는 데 쓴다 */
  let epoch = 0
  /** connect 를 부를 때마다 올린다. 끊은 뒤 다시 연결을 시작했는지 가르는 데 쓴다 */
  let joins = 0
  const listeners = new Set<() => void>()

  function snapshot(): SyncStatus {
    return {
      connected: saved !== null,
      busy,
      error,
      syncedAt: saved?.syncedAt ?? null,
      peers: saved?.devices ? countActive(saved.devices, deps.now()) : null,
    }
  }

  let current = snapshot()

  function publish(): void {
    current = snapshot()
    for (const listener of listeners) listener()
  }

  async function request(token: string, url: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) {
    let response: Response
    try {
      response = await deps.fetch(url, {
        method: init.method,
        body: init.body,
        // 브라우저 캐시가 옛 sha 를 돌려주면 올릴 때마다 409 가 난다
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...init.headers,
        },
      })
    } catch {
      throw new SyncFailure('offline')
    }
    if (response.status === 401 || response.status === 403) throw new SyncFailure('auth')
    return response
  }

  async function readRemote(token: string, etag: string | null): Promise<Remote> {
    const response = await request(token, fileUrl, { headers: etag ? { 'If-None-Match': etag } : {} })
    if (response.status === 304) return { kind: 'unchanged' }
    if (response.status === 404) {
      // 파일이 아직 없는 것인지, 토큰이 이 저장소를 못 보는 것인지 가른다
      const repo = await request(token, api)
      if (!repo.ok) throw new SyncFailure('repo')
      return { kind: 'missing' }
    }
    if (!response.ok) throw new SyncFailure('unknown')
    const body = (await response.json()) as { content?: unknown; sha?: unknown }
    if (typeof body.content !== 'string' || typeof body.sha !== 'string') throw new SyncFailure('unknown')
    try {
      const file = fromBase64(body.content)
      const read = readFile(file)
      const devices = readDevices((JSON.parse(file) as { devices?: unknown }).devices)
      return { kind: 'file', state: read.state, legacy: !read.hasGoods, devices, sha: body.sha, etag: response.headers.get('etag') }
    } catch (failure) {
      // 이 앱보다 새 버전이 쓴 파일이거나 이 앱이 쓴 파일이 아니다. 덮어쓰지 않는다
      throw new SyncFailure(failure instanceof NewerFileError ? 'outdated' : 'unknown')
    }
  }

  /** 올리고 새 sha 를 돌려준다. 그 사이 다른 기기가 올려 sha 가 어긋났으면 null */
  async function writeRemote(token: string, state: AppState, devices: Devices, sha: string | null): Promise<string | null> {
    const now = deps.now()
    const response = await request(token, fileUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `sync ${now.toISOString()}`,
        content: toBase64(encodeFile(state, devices, now)),
        ...(sha ? { sha } : {}),
      }),
    })
    if (response.status === 409 || response.status === 422) return null
    if (response.status === 404) throw new SyncFailure('repo')
    if (!response.ok) throw new SyncFailure('unknown')
    const body = (await response.json()) as { content?: { sha?: unknown } }
    if (typeof body.content?.sha !== 'string') throw new SyncFailure('unknown')
    return body.content.sha
  }

  /**
   * 받기 → 합치기 → (바뀌었으면) 올리기 → 동기화 기록 저장 → 이 기기에 적용.
   * 요청을 보낸 사이 연결을 끊었으면(alive 가 false) 그 자리에서 그만둔다. 끊으면서 이 기기 내용을 지운 것이 저장소로 올라가면 안 된다.
   *
   * 기기 목록(연결 인원)은 내용과 따로 다룬다. 저장소 목록에 이 기기가 없거나 다녀간 시각이 20시간보다 오래됐을 때만
   * 내용이 그대로여도 올린다. 다른 기기가 다시 적은 것을 받았다고 따라 올리지 않으므로 두 기기가 번갈아 올리는 일은 없다.
   */
  async function exchange(record: Saved, alive: () => boolean): Promise<void> {
    // 기기 목록을 받아 둔 적이 없으면(0.4.0 에서 저장한 기록) 조건 없이 받는다. 304 로 끝내면 다른 기기의 항목을 모른 채 덮어쓴다
    let etag = record.base && record.devices ? record.etag : null
    for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
      const remote = await readRemote(record.token, etag)
      if (!alive()) return
      // sha 가 어긋나 다시 받을 때는 조건 없이 받는다
      etag = null

      const mine = deps.getState()
      let theirs: AppState | null = null
      let sha: string | null = null
      let nextEtag: string | null = null
      let devices: Devices = {}
      /** 옛 형식 파일을 받았으면 바뀐 내용이 없어도 새 형식으로 다시 올린다. 그 뒤로는 옛 버전 기기가 이 파일을 덮어쓰지 못한다 */
      let upgrade = false
      if (remote.kind === 'unchanged') {
        theirs = record.base
        sha = record.sha
        nextEtag = record.etag
        devices = record.devices ?? {}
      } else if (remote.kind === 'file') {
        // 옛 형식 파일에 용품이 없는 것은 지운 것이 아니라 모르는 것이다. 용품은 마지막으로 맞춘 그대로라고 읽는다
        theirs = remote.legacy ? { ...remote.state, goods: (record.base ?? defaultState()).goods } : remote.state
        upgrade = remote.legacy
        sha = remote.sha
        nextEtag = remote.etag
        devices = remote.devices
      }

      // 처음 연결할 때는 맞춘 적이 없으니 기본 상태를 기준으로 두 내용을 모으고, 겹치면 저장소 값을 둔다
      const merged = theirs ? merge(record.base ?? defaultState(), mine, theirs, record.base ? 'mine' : 'theirs') : mine

      const now = deps.now()
      const seenAt = devices[deps.deviceId]?.seenAt
      const register = seenAt === undefined || since(seenAt, now) > SEEN_REFRESH_MS

      if (!theirs || !sameShared(merged, theirs) || register || upgrade) {
        devices = touch(devices, deps.deviceId, now)
        const written = await writeRemote(record.token, merged, devices, sha)
        if (!alive()) return
        if (written === null) continue
        sha = written
        nextEtag = null
      }

      // 기록을 먼저 바꾼다. 바로 아래에서 이 기기 내용을 바꿀 때 dirty() 가 새 기준으로 답해야 필요 없는 올리기가 걸리지 않는다
      saved = { token: record.token, base: merged, sha, etag: nextEtag, syncedAt: deps.now().toISOString(), devices }
      deps.storage.write(JSON.stringify(saved))
      error = null

      // 주고받는 동안 이 기기에서 고친 것을 합친 결과 위에 다시 적용한다
      const latest = deps.getState()
      const next = merge(mine, latest, merged, 'mine')
      if (!sameShared(next, latest)) deps.replaceState(next)
      return
    }
    throw new SyncFailure('unknown')
  }

  /**
   * 연결을 끊은 뒤 저장소의 기기 목록에서 이 기기를 뺀다. 못 빼도(오프라인, 막힌 토큰) 끊기는 끝난 것이고,
   * 남은 항목은 14일 뒤부터 세지 않는다.
   * 저장소 파일의 글을 그대로 두고 devices 의 이 기기 항목만 지워 다시 올린다. 이 기기의 내용은 보내지 않는다
   * ("모든 내용 지우고 처음부터"가 연결을 먼저 끊으므로, 여기서 이 기기의 내용을 올리면 지운 내용이 저장소로 간다).
   */
  async function leave(token: string, pending: Promise<unknown> | null, rejoined: () => boolean): Promise<void> {
    try {
      // 끊을 때 보내던 올리기가 이 기기 항목을 다시 적어 넣을 수 있어, 그것이 끝난 뒤에 뺀다
      if (pending) await pending
      for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
        // 그 사이 다시 연결했거나 연결하는 중이면 방금 적은 항목을 빼지 않는다
        if (rejoined()) return
        const response = await request(token, fileUrl)
        if (!response.ok) return
        const body = (await response.json()) as { content?: unknown; sha?: unknown }
        if (typeof body.content !== 'string' || typeof body.sha !== 'string') return
        const file: unknown = JSON.parse(fromBase64(body.content))
        if (!isRecord(file) || file.app !== APP_ID || !isRecord(file.devices) || !(deps.deviceId in file.devices)) return
        const devices = { ...file.devices }
        delete devices[deps.deviceId]
        if (rejoined()) return
        const written = await request(token, fileUrl, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `leave ${deps.now().toISOString()}`,
            content: toBase64(`${JSON.stringify({ ...file, devices }, null, 2)}\n`),
            sha: body.sha,
          }),
        })
        // 그 사이 다른 기기가 올렸으면 다시 받아서 뺀다
        if (written.status !== 409 && written.status !== 422) return
      }
    } catch {
      // 위 설명대로 그냥 둔다
    }
  }

  function run(record: Saved): Promise<SyncStatus> {
    const startedIn = epoch
    const alive = () => startedIn === epoch
    busy = true
    publish()
    running = exchange(record, alive)
      .catch((failure: unknown) => {
        if (alive()) error = failure instanceof SyncFailure ? failure.kind : 'unknown'
      })
      .then(() => {
        busy = false
        running = null
        publish()
        return current
      })
    return running
  }

  return {
    status: (): SyncStatus => current,

    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    /** 이 기기에 저장소로 올리지 않은 고침이 있는지 */
    dirty(): boolean {
      return saved !== null && (saved.base === null || !sameShared(deps.getState(), saved.base))
    },

    /** 저장소와 한 번 주고받는다. 연결하지 않았으면 아무것도 하지 않는다. 이미 주고받는 중이면 그 결과를 함께 받는다 */
    sync(): Promise<SyncStatus> {
      if (running) return running
      if (!saved) return Promise.resolve(current)
      return run(saved)
    },

    /**
     * 토큰을 넣어 연결한다. 한 번 주고받는 데 성공해야 토큰을 저장한다.
     * 이미 연결돼 있으면 토큰만 바꾼다(만료된 토큰 갈아 끼우기). 새 토큰이 틀리면 앞의 연결을 그대로 둔다.
     */
    async connect(token: string): Promise<SyncStatus> {
      joins += 1
      if (running) await running
      const clean = token.trim()
      return run(saved ? { ...saved, token: clean } : { token: clean, base: null, sha: null, etag: null, syncedAt: null, devices: null })
    },

    /**
     * 토큰과 동기화 기록을 이 기기에서 바로 지운다. 앱 내용과 저장소의 내용은 그대로다.
     * 돌려주는 Promise 는 저장소의 기기 목록에서 이 기기를 빼는 요청까지 끝나면(실패해도) 끝난다. 기다리지 않아도 된다
     */
    disconnect(): Promise<void> {
      const token = saved?.token
      const pending = running
      const joinsThen = joins
      epoch += 1
      saved = null
      error = null
      deps.storage.write(null)
      publish()
      return token ? leave(token, pending, () => saved !== null || joins !== joinsThen) : Promise.resolve()
    },
  }
}
