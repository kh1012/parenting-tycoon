import { Share, SquarePlus, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { isIos, isIosNonSafari } from '../lib/platform'
import { Sheet } from './Sheet'

/** 홈 화면에 추가를 권하는 작은 띠. 브라우저에서 열었을 때만 보여 준다 */
export function InstallBanner({ onOpen, onDismiss }: { onOpen: () => void; onDismiss: () => void }) {
  return (
    <div className="mx-4 mb-3 flex items-center gap-2 rounded-2xl border border-line bg-paper py-2 pl-4 pr-1.5">
      <SquarePlus size={18} className="flex-none text-sage-deep" />
      <p className="min-w-0 flex-1 text-[13.5px] leading-snug text-ink">홈 화면에 추가하면 앱처럼 열려요</p>
      <button type="button" className="btn btn-soft btn-sm flex-none" onClick={onOpen}>
        방법 보기
      </button>
      <button
        type="button"
        className="grid h-10 w-9 flex-none place-items-center text-ink-3"
        aria-label="안내 닫기"
        onClick={onDismiss}
      >
        <X size={18} />
      </button>
    </div>
  )
}

function Step({ index, children }: { index: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-sage-fill text-[14px] font-bold text-on-fill">
        {index}
      </span>
      <span className="pt-0.5 text-[15px] leading-[1.55] text-ink">{children}</span>
    </li>
  )
}

export function InstallSheet({ onClose }: { onClose: () => void }) {
  const ios = isIos()
  const otherBrowser = isIosNonSafari()
  return (
    <Sheet title="홈 화면에 추가" onClose={onClose}>
      {otherBrowser ? (
        <p className="mb-4 rounded-xl bg-amber-soft px-3 py-2.5 text-[14px] leading-snug text-amber-ink">
          지금은 Safari가 아닌 브라우저예요. 주소를 복사해 Safari에서 연 뒤 아래 순서를 따라 주세요.
        </p>
      ) : null}
      {ios ? (
        <ol className="space-y-4">
          <Step index={1}>
            Safari 아래쪽의 <b className="font-semibold">공유</b> 단추
            <Share size={16} className="mx-1 inline align-[-2px] text-sky-deep" />를 눌러요. 보이지 않으면 ⋯ 단추를 먼저 눌러요.
          </Step>
          <Step index={2}>
            목록을 내려 <b className="font-semibold">홈 화면에 추가</b>
            <SquarePlus size={16} className="mx-1 inline align-[-2px] text-sky-deep" />를 골라요.
          </Step>
          <Step index={3}>
            오른쪽 위 <b className="font-semibold">추가</b>를 누르면 홈 화면에 아이콘이 생겨요.
          </Step>
          <Step index={4}>홈 화면의 아이콘으로 열면 주소창 없이 앱처럼 보여요.</Step>
        </ol>
      ) : (
        <ol className="space-y-4">
          <Step index={1}>
            브라우저 메뉴(⋮ 또는 주소창의 설치 아이콘)를 열어요.
          </Step>
          <Step index={2}>
            <b className="font-semibold">앱 설치</b> 또는 <b className="font-semibold">홈 화면에 추가</b>를 골라요.
          </Step>
          <Step index={3}>아이폰에서는 Safari로 이 주소를 열어 공유 → 홈 화면에 추가를 눌러요.</Step>
        </ol>
      )}
      <p className="mt-5 rounded-xl bg-sand px-3 py-2.5 text-[13.5px] leading-snug text-ink-2">
        체크와 메모는 이 기기에만 저장돼요. Safari에서 쓰던 내용은 홈 화면 앱으로 넘어가지 않으니, 먼저 홈 화면에 추가한 뒤 쓰기 시작하세요.
        이미 쓴 내용은 설정의 백업 내보내기 · 불러오기로 옮길 수 있어요.
      </p>
      <button type="button" className="btn btn-primary mt-4 w-full" onClick={onClose}>
        확인
      </button>
    </Sheet>
  )
}
