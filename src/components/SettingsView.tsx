import { Download, Moon, RefreshCw, RotateCcw, Smartphone, SquarePlus, Sun, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { disconnectSync, useSyncStatus } from '../lib/autosync'
import { backupFileName, exportJson, readFile, saveBackupFile } from '../lib/backup'
import { DEFAULT_BIRTH, formatFull, isValidYmd } from '../lib/date'
import { hasSaveFailed, replaceState, resetAll, restoreHidden, setProfile } from '../lib/store'
import { applyUpdate, checkForUpdate, type UpdateCheck } from '../lib/sw'
import { setTheme, type ThemeChoice, useTheme } from '../lib/theme'
import type { AppState } from '../lib/types'
import { SyncSection } from './SyncSection'
import { Field, SectionTitle } from './ui'

interface Props {
  state: AppState
  standalone: boolean
  /** 새 버전이 받아져 새로 읽기만 남았는지 */
  updateReady: boolean
  onOpenInstall: () => void
}

const CHECK_TEXT: Record<UpdateCheck, Notice> = {
  found: { tone: 'ok', text: '새 버전을 받고 있어요. 잠시 뒤 알림이 떠요.' },
  latest: { tone: 'ok', text: '지금 쓰는 버전이 최신이에요.' },
  offline: { tone: 'bad', text: '인터넷에 연결되어 있지 않아 확인하지 못했어요.' },
  unavailable: { tone: 'bad', text: '이 화면에서는 새 버전을 확인할 수 없어요.' },
}

type Notice = { tone: 'ok' | 'bad'; text: string }

const THEMES: { id: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { id: 'system', label: '시스템', icon: Smartphone },
  { id: 'light', label: '라이트', icon: Sun },
  { id: 'dark', label: '다크', icon: Moon },
]

export function SettingsView({ state, standalone, updateReady, onOpenInstall }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [checking, setChecking] = useState(false)
  const theme = useTheme()
  const synced = useSyncStatus().connected

  // 설정을 열 때 새 버전을 한 번 확인한다. 있으면 알림이 뜬다
  useEffect(() => {
    void checkForUpdate()
  }, [])

  async function checkUpdate() {
    if (updateReady) {
      applyUpdate()
      return
    }
    setChecking(true)
    const result = await checkForUpdate()
    setChecking(false)
    setNotice(CHECK_TEXT[result])
  }

  useEffect(() => {
    if (!confirmReset) return
    const timer = setTimeout(() => setConfirmReset(false), 4000)
    return () => clearTimeout(timer)
  }, [confirmReset])

  async function exportBackup() {
    const result = await saveBackupFile(backupFileName(), exportJson(state))
    if (result === 'cancelled') return
    setNotice({
      tone: 'ok',
      text: result === 'shared' ? '백업 파일을 내보냈어요.' : '백업 파일을 내려받았어요. 파일 앱의 다운로드 폴더를 확인해 주세요.',
    })
  }

  async function importBackup(file: File) {
    try {
      const read = readFile(await file.text())
      // 0.5.0 까지 내보낸 백업에는 용품이 없다. 그런 백업을 불러와도 지금 용품은 남긴다
      const next = read.hasGoods ? read.state : { ...read.state, goods: state.goods }
      replaceState(next)
      setNotice({ tone: 'ok', text: `백업을 불러왔어요. 출산일 ${formatFull(next.profile.birthDate)} 기준으로 바뀌었어요.` })
    } catch (error) {
      setNotice({ tone: 'bad', text: error instanceof Error ? error.message : '파일을 읽지 못했어요.' })
    }
  }

  return (
    <div className="px-4 pt-3">
      <header className="px-1 pb-3">
        <h1 className="text-[22px] font-extrabold tracking-tight">설정</h1>
      </header>

      {hasSaveFailed() ? (
        <p className="mb-3 rounded-2xl bg-coral-soft px-4 py-3 text-[14px] leading-snug text-coral">
          이 기기에 저장하지 못했어요. 개인정보 보호 브라우징을 끄거나 저장 공간을 확인한 뒤, 백업 내보내기로 내용을 먼저 보관해 주세요.
        </p>
      ) : null}

      <section className="card space-y-4 p-4">
        <Field label="태명 또는 이름">
          <input
            className="field"
            value={state.profile.name}
            onChange={(event) => setProfile({ name: event.target.value })}
            placeholder="예: 튼튼이"
            maxLength={20}
          />
        </Field>
        <Field
          label="출산일 (예정일)"
          hint="D-Day, 월령, 월별 탭, 기한이 이 날짜로 계산돼요. 실제 출산일이 정해지면 바꿔 주세요."
        >
          <input
            className="field"
            type="date"
            value={state.profile.birthDate}
            onChange={(event) => {
              if (isValidYmd(event.target.value)) setProfile({ birthDate: event.target.value })
            }}
          />
        </Field>
        {state.profile.birthDate !== DEFAULT_BIRTH ? (
          <button type="button" className="btn btn-plain btn-sm" onClick={() => setProfile({ birthDate: DEFAULT_BIRTH })}>
            <RotateCcw size={14} />
            예정일(2027.2.27)로 되돌리기
          </button>
        ) : null}
      </section>

      <div className="mt-7">
        <SectionTitle>화면 테마</SectionTitle>
        <section className="card p-4">
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-sand p-1.5" role="radiogroup" aria-label="화면 테마">
            {THEMES.map((item) => {
              const active = theme === item.id
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTheme(item.id)}
                  className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-[15px] font-bold transition-colors ${
                    active ? 'bg-raised text-ink shadow-sm' : 'text-ink-3'
                  }`}
                >
                  <Icon size={16} />
                  {item.label}
                </button>
              )
            })}
          </div>
          <p className="mt-2.5 text-[12.5px] leading-snug text-ink-3">
            시스템은 기기의 화면 모드(라이트, 다크) 설정을 따라요. 이 기기에만 적용돼요.
          </p>
        </section>
      </div>

      <SyncSection />

      <div className="mt-7">
        <SectionTitle>백업</SectionTitle>
        <section className="card p-4">
          <p className="text-[14px] leading-[1.55] text-ink-2">
            {synced
              ? '동기화를 켜 두어도 JSON 파일로 내보내 두면 실수로 지운 내용을 되돌릴 때 불러올 수 있어요.'
              : '체크, 메모, 연락처, 직접 더한 할 일은 이 기기에만 저장돼요. JSON 파일로 내보내 두면 기기를 바꾸거나 배우자 폰으로 옮길 때 불러올 수 있어요.'}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-primary" onClick={() => void exportBackup()}>
              <Download size={17} />
              내보내기
            </button>
            <button type="button" className="btn btn-soft" onClick={() => fileInput.current?.click()}>
              <Upload size={17} />
              불러오기
            </button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void importBackup(file)
            }}
          />
          <p className="mt-2 text-[12.5px] leading-snug text-ink-3">
            불러오면 지금 내용이 백업 파일의 내용으로 바뀌어요.{synced ? ' 동기화 중이면 배우자 기기의 내용도 함께 바뀌어요.' : ''}
          </p>
          {notice ? (
            <p
              role="status"
              className={`mt-3 rounded-xl px-3 py-2.5 text-[14px] leading-snug ${
                notice.tone === 'ok' ? 'bg-sage-soft text-sage-deep' : 'bg-coral-soft text-coral'
              }`}
            >
              {notice.text}
            </p>
          ) : null}
        </section>
      </div>

      <div className="mt-7">
        <SectionTitle>앱</SectionTitle>
        <section className="card divide-y divide-line">
          <button
            type="button"
            className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left"
            disabled={checking}
            onClick={() => void checkUpdate()}
          >
            <RefreshCw size={19} className="flex-none text-sage-deep" />
            <span className="flex-1 text-[15px] font-semibold">{updateReady ? '새 버전이 있어요' : '새 버전 확인'}</span>
            <span className={`text-[13px] ${updateReady ? 'font-bold text-sage-deep' : 'text-ink-3'}`}>
              {updateReady ? '업데이트' : checking ? '확인 중' : '확인'}
            </span>
          </button>
          <button type="button" className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left" onClick={onOpenInstall}>
            <SquarePlus size={19} className="flex-none text-sage-deep" />
            <span className="flex-1 text-[15px] font-semibold">홈 화면에 추가하는 방법</span>
            <span className="text-[13px] text-ink-3">{standalone ? '추가됨' : '보기'}</span>
          </button>
          <button
            type="button"
            className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left disabled:opacity-45"
            disabled={state.hidden.length === 0}
            onClick={() => {
              const count = state.hidden.length
              restoreHidden()
              setNotice({ tone: 'ok', text: `지운 기본 항목 ${count}개를 되돌렸어요.` })
            }}
          >
            <RotateCcw size={19} className="flex-none text-sage-deep" />
            <span className="flex-1 text-[15px] font-semibold">지운 기본 항목 되돌리기</span>
            <span className="text-[13px] text-ink-3">{state.hidden.length}개</span>
          </button>
          <button
            type="button"
            className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true)
                return
              }
              // 이 기기만 처음 상태로 돌린다. 연결을 먼저 끊어 배우자 기기와 저장소의 내용은 지우지 않는다
              disconnectSync()
              resetAll()
              setConfirmReset(false)
              setNotice({
                tone: 'ok',
                text: synced
                  ? '이 기기의 내용을 처음 상태로 되돌리고 동기화 연결을 끊었어요. 배우자 기기의 내용은 그대로예요.'
                  : '모든 내용을 처음 상태로 되돌렸어요.',
              })
            }}
          >
            <Trash2 size={19} className="flex-none text-coral" />
            <span className="flex-1 text-[15px] font-semibold text-coral">
              {confirmReset ? '한 번 더 누르면 모두 지워요' : '모든 내용 지우고 처음부터'}
            </span>
          </button>
        </section>
        <p className="mt-4 px-1 text-[12.5px] leading-relaxed text-ink-3">
          육아 타이쿤 {__APP_VERSION__} ({__APP_COMMIT__}) · 빌드 {__APP_BUILT_AT__.slice(0, 16).replace('T', ' ')} UTC
        </p>
      </div>
    </div>
  )
}
