import { todayYmd } from './date'
import { normalize } from './store'
import type { AppState } from './types'

export const APP_ID = 'parenting-tycoon'

/**
 * 백업 파일 · 동기화 파일의 형식 버전.
 * 1(0.5.0 까지)은 내용을 state 키에 두었고, 2(0.6.0, 용품이 생긴 버전)부터 data 키에 둔다.
 * 0.5.0 까지의 앱은 state 키가 없는 파일을 읽지 않는다. 그래서 용품을 모르는 옛 버전이
 * 새 파일을 받아 용품을 뺀 채 다시 올리는 일이 생기지 않는다(옛 기기는 업데이트할 때까지 동기화가 멈춘다).
 * 지금 버전이 모르는 내용이 생기면 이 숫자를 올린다. 더 큰 숫자의 파일은 읽지 않는다.
 */
export const FILE_VERSION = 2

/** 이 앱의 파일이지만 지금 버전보다 새 형식이다. 앱을 업데이트해야 읽을 수 있다 */
export class NewerFileError extends Error {
  constructor() {
    super('이 앱보다 새 버전에서 만든 파일이에요. 앱을 업데이트한 뒤 다시 해 주세요.')
  }
}

export function exportJson(state: AppState): string {
  return JSON.stringify({ app: APP_ID, version: FILE_VERSION, exportedAt: new Date().toISOString(), data: state }, null, 2)
}

export function backupFileName(): string {
  return `parenting-tycoon-${todayYmd()}.json`
}

export interface ReadFile {
  state: AppState
  /** 파일에 용품 목록이 들어 있는지. 버전 1 파일(0.5.0 까지)에는 없다 */
  hasGoods: boolean
}

/** 백업 파일 · 동기화 파일의 글을 읽어 상태로 바꾼다. 이 앱의 파일이 아니면 Error, 새 형식이면 NewerFileError 를 던진다 */
export function readFile(text: string): ReadFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('JSON 형식이 아니에요. 내보내기로 만든 파일을 골라 주세요.')
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('육아 타이쿤 백업 파일이 아니에요.')
  }
  const record = data as Record<string, unknown>
  if (record.app !== APP_ID) throw new Error('육아 타이쿤 백업 파일이 아니에요.')
  const version = typeof record.version === 'number' ? record.version : 1
  if (version > FILE_VERSION) throw new NewerFileError()
  const payload = version >= 2 ? record.data : record.state
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error('육아 타이쿤 백업 파일이 아니에요.')
  }
  return { state: normalize(payload), hasGoods: Array.isArray((payload as Record<string, unknown>).goods) }
}

/** 백업 파일 글을 읽어 상태로 바꾼다. 이 앱의 백업이 아니면 Error 를 던진다 */
export function parseBackup(text: string): AppState {
  return readFile(text).state
}

export type SaveResult = 'shared' | 'downloaded' | 'cancelled'

/** iOS 에서는 공유 시트(파일에 저장), 그 밖에는 내려받기 */
export async function saveBackupFile(name: string, text: string): Promise<SaveResult> {
  const file = new File([text], name, { type: 'application/json' })
  if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      // 공유를 못 쓰는 환경이면 아래 내려받기로 넘어간다
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
