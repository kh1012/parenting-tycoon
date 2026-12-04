import { Cloud, CloudOff, RefreshCw, Users } from 'lucide-react'
import { useState } from 'react'
import { connectSync, disconnectSync, syncNow, useSyncStatus } from '../lib/autosync'
import type { SyncError } from '../lib/sync'
import { SectionTitle } from './ui'

const ERROR_TEXT: Record<SyncError, string> = {
  auth: '토큰이 맞지 않거나 만료됐어요. 새 토큰을 넣어 주세요.',
  repo: '이 토큰으로는 데이터 저장소를 볼 수 없어요. 토큰을 만들 때 고른 저장소와 Contents 권한을 확인해 주세요.',
  offline: '인터넷에 연결되어 있지 않아요.',
  outdated: '이 기기의 앱이 옛 버전이라 맞추지 못했어요. 앱을 업데이트하면 다시 맞춰져요.',
  unknown: '동기화하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
}

function errorText(error: SyncError, connected: boolean): string {
  // 연결된 기기는 인터넷이 돌아오면 autosync.ts 가 다시 맞춘다
  return error === 'offline' && connected ? `${ERROR_TEXT.offline} 연결되면 다시 맞춰요.` : ERROR_TEXT[error]
}

function formatSyncedAt(iso: string): string {
  return new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/** 설정의 동기화 영역: 토큰을 넣어 배우자 기기와 같은 내용을 본다 */
export function SyncSection() {
  const status = useSyncStatus()
  const [token, setToken] = useState('')
  const [connecting, setConnecting] = useState(false)
  // 토큰 문제로 멈췄을 때만 연결된 상태에서도 입력란을 보여 준다
  const needsToken = !status.connected || status.error === 'auth' || status.error === 'repo'

  async function connect() {
    setConnecting(true)
    const result = await connectSync(token)
    setConnecting(false)
    if (result.connected && !result.error) setToken('')
  }

  return (
    <div className="mt-7">
      <SectionTitle>동기화</SectionTitle>
      <section className="card p-4">
        {status.connected ? (
          <>
            <div className="flex items-center gap-2.5">
              <Cloud size={19} className="flex-none text-sage-deep" />
              <span className="flex-1 text-[15px] font-semibold">연결됨</span>
              <span className="text-[13px] text-ink-3" role="status">
                {status.busy ? '동기화 중' : status.syncedAt ? formatSyncedAt(status.syncedAt) : ''}
              </span>
            </div>
            {/* 기기 목록을 한 번 받은 뒤에만 보인다 */}
            {status.peers !== null ? (
              <div className="mt-2.5 flex items-center gap-2.5 border-t border-line pt-2.5">
                <Users size={19} className="flex-none text-ink-3" />
                <span className="flex-1 text-[15px] text-ink-2">연결 인원</span>
                <span className="text-[15px] font-semibold tabular-nums">{status.peers}명</span>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-[14px] leading-[1.55] text-ink-2">
            두 기기에 같은 토큰을 넣으면 체크, 메모, 연락처, 용품, 직접 더한 할 일을 배우자와 함께 봐요. 토큰은 이 기기에만 저장돼요.
          </p>
        )}

        {status.error ? (
          <p role="alert" className="mt-3 rounded-xl bg-coral-soft px-3 py-2.5 text-[14px] leading-snug text-coral">
            {errorText(status.error, status.connected)}
          </p>
        ) : null}

        {needsToken ? (
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              void connect()
            }}
          >
            <input
              className="field min-w-0 flex-1"
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="github_pat_..."
              aria-label="동기화 토큰"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
            <button type="submit" className="btn btn-primary flex-none" disabled={connecting || token.trim() === ''}>
              {connecting ? '연결 중' : '연결'}
            </button>
          </form>
        ) : null}

        {status.connected ? (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-soft" disabled={status.busy} onClick={syncNow}>
                <RefreshCw size={17} />
                지금 동기화
              </button>
              <button type="button" className="btn btn-plain" onClick={disconnectSync}>
                <CloudOff size={17} />
                연결 끊기
              </button>
            </div>
            <p className="mt-2.5 text-[12.5px] leading-snug text-ink-3">
              고친 내용은 2초 뒤에 올라가고, 배우자가 고친 내용은 앱을 열 때와 1분마다 받아요. 연결을 끊어도 이 기기의 내용은 남아요.
              연결 인원은 최근 14일 안에 동기화한 기기 수예요. 한 사람이 기기 두 대를 연결하면 2명으로 세요.
            </p>
          </>
        ) : null}
      </section>
    </div>
  )
}
