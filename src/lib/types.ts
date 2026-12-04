export type CategoryId = 'urgent' | 'admin' | 'health' | 'care' | 'goods' | 'life'

/** 기한: 출생일에 더할 일수 또는 개월 수 */
export type Due = { days: number } | { months: number }

export interface GuideLink {
  label: string
  url: string
}

export interface Guide {
  /** 준비물 */
  prepare?: string[]
  /** 신청처 · 연락할 곳 */
  where?: string[]
  /** 팁 · 주의할 점 */
  tips?: string[]
  links?: GuideLink[]
}

export type ContactKind = 'center' | 'helper' | 'massage' | 'office' | 'custom'

/** 앱에 처음부터 들어 있는 할 일 */
export interface SeedTodo {
  id: string
  /** 0 = 출산한 달, 12 = 첫 돌이 있는 달 */
  month: number
  category: CategoryId
  title: string
  /** 제목 아래 한 줄 설명 */
  summary?: string
  due?: Due
  /** 기한 옆에 붙일 말. 없으면 "까지" */
  dueNote?: string
  /** 생후 며칠째 기념일인지(50, 100, 200). 카드에 날짜를 보여 준다 */
  dday?: number
  /** 연락처 탭의 어느 카드와 이어지는지 */
  contact?: ContactKind
  /** 전입지 가이드와 이어지는 항목 */
  residence?: boolean
  guide: Guide
}

/** 사용자가 직접 더한 할 일 */
export interface CustomTodo {
  id: string
  month: number
  category: CategoryId
  title: string
  detail: string
  createdAt: string
}

/** 화면에 그리는 할 일 한 줄(기본 항목 + 직접 더한 항목) */
export interface TodoItem {
  id: string
  month: number
  category: CategoryId
  title: string
  seed?: SeedTodo
  custom?: CustomTodo
  /** 기본 항목의 제목 · 분류를 사용자가 고쳤는지 */
  edited: boolean
}

export interface Contact {
  id: string
  kind: ContactKind
  label: string
  /** 업체 이름 · 담당자 */
  name: string
  phone: string
  memo: string
}

/** 육아용품 한 가지(살 것 · 산 것) */
export interface GoodsItem {
  id: string
  /** 분류 이름(식사, 수면 …). 사용자가 새로 만들 수 있다 */
  group: string
  name: string
  /** 브랜드, 산 곳, 받은 사람 같은 메모 */
  note: string
  /** 가격(원). 아직 넣지 않았으면 null. 0 은 넣은 값이다(받은 것 등) */
  price: number | null
  /** 구매했다고 표시한 시각(ISO). 아직 사지 않았으면 null */
  boughtAt: string | null
  createdAt: string
}

export type ResidenceChoice = 'undecided' | 'bundang' | 'seoul'

export interface AppState {
  v: 1
  profile: {
    /** 태명 또는 이름 */
    name: string
    /** 출산일(예정일), YYYY-MM-DD */
    birthDate: string
  }
  /** 할 일 id → 체크한 시각 */
  checks: Record<string, string>
  /** 할 일 id → 개인 메모 */
  notes: Record<string, string>
  custom: CustomTodo[]
  /** 기본 항목 id → 사용자가 고친 값 */
  edits: Record<string, { title?: string; category?: CategoryId }>
  /** 사용자가 지운 기본 항목 id */
  hidden: string[]
  contacts: Contact[]
  goods: GoodsItem[]
  quickMemo: string
  residence: {
    choice: ResidenceChoice
    /** 아내가 사는 서울 자치구 */
    seoulGu: string
    memo: string
    /** 체크포인트 id → 확인함 */
    checks: Record<string, boolean>
  }
  installDismissed: boolean
}
