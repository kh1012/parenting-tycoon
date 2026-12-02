import type { GuideLink } from '../lib/types'

/** 조사한 때. 화면에 그대로 보여 준다 */
export const RESEARCHED_AT = '2026년 12월'

export type Lean = 'bundang' | 'seoul' | 'same' | 'check'

export interface CompareRow {
  id: string
  topic: string
  bundang: string
  seoul: string
  /** 어느 쪽이 유리한지: same = 차이 없음, check = 확인해야 알 수 있음 */
  lean: Lean
  note?: string
}

export const COMPARE_ROWS: CompareRow[] = [
  {
    id: 'birth-grant',
    topic: '지자체 출산지원금',
    bundang: '성남시 출산장려금 첫째 30만원(1회). 부 또는 모가 출산일 기준 180일 전부터 성남시에 주민등록 + 아기 성남시 주민등록',
    seoul: '자치구 출산축하금. 구마다 금액과 요건이 다르고 없는 구도 있음',
    lean: 'check',
    note: '아내가 사는 구의 금액을 확인해야 견줄 수 있음',
  },
  {
    id: 'postpartum',
    topic: '산후조리 지원',
    bundang: '경기도 산후조리비(50만원 지역화폐)는 2026년 10월 1일 종료. 성남시 자체 지원 여부는 분당구보건소에 확인',
    seoul: '서울형 산후조리경비 첫째 100만원 바우처. 산모 서울 거주 + 아기 서울 출생신고. 조리원 기본 이용료에는 사용 불가',
    lean: 'seoul',
    note: '산후도우미 본인부담금, 산후 마사지 등에 쓸 수 있어 이미 예약한 업체 비용과 맞물림(사용처 등록 여부 확인)',
  },
  {
    id: 'taxi',
    topic: '이동 지원',
    bundang: '해당 사업 없음(성남시 자체 사업 여부 확인)',
    seoul: '서울엄마아빠택시: 24개월 이하 영아 1명당 연 10만원 택시 포인트(총 2회). 서울에 주민등록을 둔 실제 양육자',
    lean: 'seoul',
  },
  {
    id: 'pregnant-transit',
    topic: '임산부 교통비',
    bundang: '아기 전입지와 상관없음',
    seoul: '아내가 서울 거주라 이미 대상: 첫째 70만원, 임신 12주 ~ 출산 후 6개월 안에 신청',
    lean: 'same',
    note: '아직 신청하지 않았다면 출산 후 6개월 안에 신청',
  },
  {
    id: 'helper-voucher',
    topic: '산후도우미 정부 바우처',
    bundang: '아기 전입지와 상관없음',
    seoul: '산모 주소지(서울) 보건소 기준으로 신청',
    lean: 'same',
  },
  {
    id: 'national',
    topic: '전국 공통 급여',
    bundang: '첫만남이용권 200만원, 부모급여 0세 월 100만원, 아동수당 월 10만원',
    seoul: '같음',
    lean: 'same',
    note: '전기요금 경감은 아기 주민등록지의 전기 계약에 적용',
  },
  {
    id: 'daycare',
    topic: '어린이집',
    bundang: '입소대기는 주민등록지와 다른 지역에도 신청 가능',
    seoul: '같음. 다만 지자체 거주자 우선 · 가점을 두는 곳이 있음',
    lean: 'check',
    note: '내년 3월에 실제로 등 · 하원할 지역을 기준으로 봄',
  },
]

export interface Checkpoint {
  id: string
  text: string
  hint?: string
}

export const CHECKPOINTS: Checkpoint[] = [
  {
    id: 'real-home',
    text: '아기가 실제로 지낼 집이 어디인지 정함',
    hint: '지원 사업 대부분이 주민등록과 실제 거주가 같을 것을 요구함',
  },
  {
    id: 'gu-grant',
    text: '아내가 사는 구의 출산축하금 금액과 요건 확인',
    hint: '구청 누리집 또는 120 다산콜',
  },
  {
    id: 'seongnam-grant',
    text: '성남시 출산장려금 금액 · 거주 요건 · 신청 기한 확인',
    hint: '분당구 행정복지센터',
  },
  {
    id: 'seongnam-postpartum',
    text: '성남시 자체 산후조리 지원이 있는지 확인',
    hint: '분당구보건소',
  },
  {
    id: 'seoul-postpartum',
    text: '서울형 산후조리경비의 산모 거주 기간 요건과 신청 기한 확인',
    hint: '120 다산콜 또는 몽땅정보통. 자료마다 60일 · 180일로 다름',
  },
  {
    id: 'daycare-area',
    text: '내년 3월 어린이집을 어느 지역으로 보낼지 정함',
    hint: '복직 뒤 등 · 하원 동선',
  },
  {
    id: 'move-plan',
    text: '1 ~ 2년 안에 합가 · 이사 계획이 있는지 확인',
    hint: '지원금을 받은 뒤 전출하면 환수 · 중단되는 사업이 있음',
  },
]

export const RESIDENCE_LINKS: GuideLink[] = [
  { label: '서울 탄생육아 몽땅정보통', url: 'https://umppa.seoul.go.kr' },
  { label: '성남시청', url: 'https://www.seongnam.go.kr' },
  { label: '정부24 행복출산 원스톱', url: 'https://www.gov.kr/portal/onestopSvc/happyBirth' },
]

export const SEOUL_GU = [
  '강남구',
  '강동구',
  '강북구',
  '강서구',
  '관악구',
  '광진구',
  '구로구',
  '금천구',
  '노원구',
  '도봉구',
  '동대문구',
  '동작구',
  '마포구',
  '서대문구',
  '서초구',
  '성동구',
  '성북구',
  '송파구',
  '양천구',
  '영등포구',
  '용산구',
  '은평구',
  '종로구',
  '중구',
  '중랑구',
]

/** 공공 상담 번호. 누구에게나 같은 번호만 넣는다 */
export const PUBLIC_NUMBERS: { label: string; phone: string; note: string }[] = [
  { label: '응급 · 구급', phone: '119', note: '응급 의료 상담도 119' },
  { label: '보건복지상담센터', phone: '129', note: '부모급여 · 아동수당 · 바우처' },
  { label: '질병관리청', phone: '1339', note: '예방접종 문의' },
  { label: '국민건강보험공단', phone: '1577-1000', note: '피부양자 등록 · 영유아검진' },
  { label: '서울 다산콜', phone: '02-120', note: '서울시 · 자치구 지원 사업' },
  { label: '경기도 콜센터', phone: '031-120', note: '경기도 · 성남시 지원 사업' },
  { label: '정부민원안내', phone: '110', note: '어디에 물어야 할지 모를 때' },
]
