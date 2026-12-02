import { useSyncExternalStore } from 'react'
import { loadDeviceId } from './device'
import { getState, replaceState, subscribe as subscribeStore } from './store'
import { createSync, type SyncStatus } from './sync'

/**
 * 토큰과 마지막으로 맞춘 상태를 두는 키.
 * 기기마다 따로 두는 값이라 백업 · 초기화 대상(store.ts)에 넣지 않고, 저장소 파일에도 넣지 않는다.
 */
export const SYNC_KEY = 'parenting-tycoon:sync'

/** 고친 뒤 이만큼 더 고치지 않으면 올린다 */
const PUSH_DELAY_MS = 2000
/** 화면이 켜져 있는 동안 저장소를 확인하는 간격 */
const PULL_EVERY_MS = 60_000
/** 화면으로 돌아올 때의 확인은 이 간격보다 자주 하지 않는다 */
const RESUME_GAP_MS = 5000

const engine = createSync({
  fetch: (input, init) => fetch(input, init),
  repo: __SYNC_REPO__,
  deviceId: loadDeviceId(typeof localStorage === 'undefined' ? null : localStorage),
  now: () => new Date(),
  storage: {
    read() {
      try {
        return localStorage.getItem(SYNC_KEY)
      } catch {
        return null
      }
    },
    write(text) {
      try {
        if (text === null) localStorage.removeItem(SYNC_KEY)
        else localStorage.setItem(SYNC_KEY, text)
      } catch {
        // 저장이 막힌 브라우저에서는 이번에 열어 둔 동안만 연결이 유지된다
      }
    },
  },
  getState,
  replaceState,
})

let pushTimer: number | undefined
let lastRun = 0

/** 토큰 문제는 다시 해도 같은 결과라, 새 토큰을 넣을 때까지 자동으로는 부르지 않는다 */
function blocked(): boolean {
  const error = engine.status().error
  return error === 'auth' || error === 'repo'
}

function run(): void {
  window.clearTimeout(pushTimer)
  lastRun = Date.now()
  void engine.sync().then((status) => {
    // 주고받는 동안 고친 것이 남았으면 이어서 올린다. 실패했으면 다음 확인 때 다시 한다
    if (!status.error && engine.dirty()) schedulePush()
  })
}

function schedulePush(): void {
  window.clearTimeout(pushTimer)
  pushTimer = window.setTimeout(run, PUSH_DELAY_MS)
}

/**
 * 언제 맞출지 건다: 앱을 열 때, 고친 뒤 2초, 화면으로 돌아올 때, 화면에서 내려갈 때(밀린 고침이 있으면),
 * 인터넷이 다시 연결될 때, 화면이 켜져 있는 동안 1분마다. 토큰을 넣지 않은 기기에서는 아무것도 보내지 않는다.
 */
export function startSync(): void {
  subscribeStore(() => {
    if (engine.dirty() && !blocked()) schedulePush()
  })

  document.addEventListener('visibilitychange', () => {
    if (blocked()) return
    if (document.visibilityState === 'hidden') {
      if (engine.dirty()) run()
      return
    }
    if (Date.now() - lastRun > RESUME_GAP_MS) run()
  })

  window.addEventListener('online', () => {
    if (!blocked()) run()
  })

  window.setInterval(() => {
    if (document.visibilityState === 'visible' && !blocked()) run()
  }, PULL_EVERY_MS)

  if (!blocked()) run()
}

/** 토큰을 넣어 연결한다. 한 번 주고받는 데 성공해야 연결된다 */
export async function connectSync(token: string): Promise<SyncStatus> {
  window.clearTimeout(pushTimer)
  lastRun = Date.now()
  const status = await engine.connect(token)
  if (!status.error && engine.dirty()) schedulePush()
  return status
}

/** 이 기기에서 토큰을 지운다. 앱 내용과 저장소의 내용은 그대로고, 저장소의 기기 목록에서 이 기기만 뒤에서 뺀다 */
export function disconnectSync(): void {
  window.clearTimeout(pushTimer)
  void engine.disconnect()
}

/** 설정의 "지금 동기화" */
export function syncNow(): void {
  run()
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(engine.subscribe, engine.status, engine.status)
}
