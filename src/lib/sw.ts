import { useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'

/** 앱을 켜 둔 채로 둘 때 새 버전을 확인하는 간격 */
const CHECK_EVERY_MS = 60 * 60 * 1000
/** 화면으로 돌아올 때의 확인은 이 간격보다 자주 하지 않는다 */
const CHECK_GAP_MS = 60 * 1000

export type UpdateCheck = 'found' | 'latest' | 'offline' | 'unavailable'

let registration: ServiceWorkerRegistration | undefined
let updateReady = false
let lastCheck = 0
const listeners = new Set<() => void>()

/** 새 서비스 워커가 이 페이지를 맡았다. 화면은 아직 옛 코드라 새로 읽어야 바뀐다 */
function markReady(): void {
  if (updateReady) return
  updateReady = true
  for (const listener of listeners) listener()
}

/** 서버의 sw.js 를 다시 받아 견준다. 바뀌었으면 새 서비스 워커가 설치되고 곧 markReady 가 불린다 */
export async function checkForUpdate(): Promise<UpdateCheck> {
  if (updateReady) return 'found'
  if (!registration) return 'unavailable'
  if (!navigator.onLine) return 'offline'
  lastCheck = Date.now()
  try {
    await registration.update()
  } catch {
    return 'offline'
  }
  return registration.installing || registration.waiting || updateReady ? 'found' : 'latest'
}

/**
 * 서비스 워커를 등록하고 새 버전을 지켜본다.
 * 홈 화면 앱은 다시 열어도 페이지를 새로 읽지 않는 때가 많아(브라우저가 sw.js 를 확인하지 않음),
 * 화면으로 돌아올 때와 한 시간마다 직접 확인한다.
 */
export function startServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return

  // 처음 설치할 때도 controllerchange 가 한 번 온다. 그 뒤에 오는 것만 새 버전이다
  let controlled = Boolean(navigator.serviceWorker.controller)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (controlled) markReady()
    controlled = true
  })

  registerSW({
    immediate: true,
    // 기본 동작은 바로 새로 읽기다. 쓰던 내용이 사라지지 않게 알림을 띄우고 사용자가 누를 때 새로 읽는다
    onNeedReload: markReady,
    onRegisteredSW(_url, reg) {
      if (!reg) return
      registration = reg
      window.setInterval(() => void checkForUpdate(), CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return
        if (Date.now() - lastCheck < CHECK_GAP_MS) return
        void checkForUpdate()
      })
    },
  })
}

/** 새 버전으로 바꾼다. 새 서비스 워커가 이미 맡고 있으므로 새로 읽으면 새 파일이 온다 */
export function applyUpdate(): void {
  window.location.reload()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** 새 버전이 받아져 새로 읽기만 남았는지 */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => updateReady,
    () => false,
  )
}
