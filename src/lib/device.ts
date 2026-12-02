/**
 * 이 기기를 가리키는 무작위 id 를 두는 키. 동기화의 연결 인원을 세는 데만 쓴다(sync.ts).
 * 기기마다 따로 두는 값이라 백업 · 초기화 대상(store.ts)에 넣지 않는다.
 * 연결을 끊어도 남겨서, 다시 연결하면 같은 기기로 센다.
 */
export const DEVICE_KEY = 'parenting-tycoon:device'

const ID_FORMAT = /^[\w-]{8,64}$/

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // randomUUID 는 https 에서만 있다. http 로 연 개발 화면에서는 이 값으로 대신한다
  const part = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0')
  return `${Date.now().toString(36)}-${part()}${part()}`
}

/** 저장해 둔 id 를 돌려주고, 없으면 만들어 저장한다. 저장이 막힌 브라우저에서는 열 때마다 새 id 가 나온다 */
export function loadDeviceId(storage: Pick<Storage, 'getItem' | 'setItem'> | null): string {
  try {
    const saved = storage?.getItem(DEVICE_KEY)
    if (saved && ID_FORMAT.test(saved)) return saved
  } catch {
    // 아래에서 새로 만든다
  }
  const id = randomId()
  try {
    storage?.setItem(DEVICE_KEY, id)
  } catch {
    // 이번에 열어 둔 동안만 이 id 를 쓴다
  }
  return id
}
