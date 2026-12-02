/** 홈 화면에서 연 앱(standalone)인지 */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches
}

export function isIos(): boolean {
  const ua = navigator.userAgent
  // iPadOS 는 Mac 으로 알리므로 터치 수로 가린다
  return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** iOS 의 Safari 가 아닌 브라우저 · 앱 안 브라우저. 홈 화면에 추가가 메뉴에 없을 수 있다 */
export function isIosNonSafari(): boolean {
  if (!isIos()) return false
  return /CriOS|FxiOS|EdgiOS|KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//.test(navigator.userAgent)
}

/** 전화번호에서 tel: 주소를 만든다. 숫자가 없으면 null */
export function telHref(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, '')
  return digits.length >= 3 ? `tel:${digits}` : null
}
