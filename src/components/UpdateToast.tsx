import { applyUpdate } from '../lib/sw'

/** 새 버전이 받아졌을 때 화면 아래에 뜨는 알림. withFab 이면 추가 단추(할 일 · 용품) 자리를 비운다 */
export function UpdateToast({ withFab }: { withFab: boolean }) {
  return (
    <div className="update-toast" data-fab={withFab} role="status">
      <span className="min-w-0 truncate text-[15px] font-semibold">새 버전이 있어요</span>
      <button type="button" className="update-toast-btn" onClick={applyUpdate}>
        업데이트
      </button>
    </div>
  )
}
