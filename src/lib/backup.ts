import { todayYmd } from './date'
import { normalize } from './store'
import type { AppState } from './types'

export const APP_ID = 'parenting-tycoon'

export function exportJson(state: AppState): string {
  return JSON.stringify({ app: APP_ID, version: 1, exportedAt: new Date().toISOString(), state }, null, 2)
}

export function backupFileName(): string {
  return `parenting-tycoon-${todayYmd()}.json`
}

/** 백업 파일 글을 읽어 상태로 바꾼다. 이 앱의 백업이 아니면 Error 를 던진다 */
export function parseBackup(text: string): AppState {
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
  if (record.app !== APP_ID || typeof record.state !== 'object' || record.state === null) {
    throw new Error('육아 타이쿤 백업 파일이 아니에요.')
  }
  return normalize(record.state)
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
