import { Check, ExternalLink, Info } from 'lucide-react'
import { CHECKPOINTS, COMPARE_ROWS, type Lean, RESEARCHED_AT, RESIDENCE_LINKS, SEOUL_GU } from '../data/residence'
import { setResidence, toggleResidenceCheck } from '../lib/store'
import type { AppState, ResidenceChoice } from '../lib/types'
import { Field, SectionTitle } from './ui'

const CHOICES: { id: ResidenceChoice; label: string }[] = [
  { id: 'undecided', label: '미정' },
  { id: 'bundang', label: '분당' },
  { id: 'seoul', label: '서울' },
]

const LEAN_TEXT: Record<Lean, { label: string; className: string }> = {
  seoul: { label: '서울 쪽 지원이 큼', className: 'bg-sky-soft text-sky-deep' },
  bundang: { label: '분당 쪽 지원이 큼', className: 'bg-sage-soft text-sage-deep' },
  same: { label: '차이 없음', className: 'bg-sand text-ink-2' },
  check: { label: '확인 필요', className: 'bg-amber-soft text-amber-ink' },
}

export function ResidenceView({ state }: { state: AppState }) {
  const residence = state.residence
  const doneCount = CHECKPOINTS.filter((point) => residence.checks[point.id]).length
  const gu = residence.seoulGu
  const searchUrl = gu
    ? `https://search.naver.com/search.naver?query=${encodeURIComponent(`서울 ${gu} 출산축하금 출산지원금`)}`
    : null

  return (
    <div className="px-4 pt-3">
      <header className="px-1 pb-3">
        <h1 className="text-[22px] font-extrabold tracking-tight">아기 전입지 결정 가이드</h1>
        <p className="mt-0.5 text-[13.5px] leading-snug text-ink-2">
          부부가 세대분리 상태라 출생신고 때 아기를 올릴 세대를 골라요. 분당(남편 세대)과 서울(아내 세대)의 혜택을 견줘 보세요.
        </p>
      </header>

      <section className="card p-4">
        <span className="mb-2 block text-[14px] font-bold">우리 결정</span>
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-sand p-1.5" role="radiogroup" aria-label="아기 전입지">
          {CHOICES.map((choice) => {
            const active = residence.choice === choice.id
            return (
              <button
                key={choice.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setResidence({ choice: choice.id })}
                className={`h-11 rounded-xl text-[15px] font-bold transition-colors ${
                  active ? 'bg-paper text-ink shadow-sm' : 'text-ink-3'
                }`}
              >
                {choice.label}
              </button>
            )
          })}
        </div>

        <div className="mt-4 space-y-4">
          <Field label="아내가 사는 서울 자치구" hint="구마다 출산축하금이 달라요. 고르면 검색 단추가 나와요.">
            <select className="field" value={gu} onChange={(event) => setResidence({ seoulGu: event.target.value })}>
              <option value="">고르지 않음</option>
              {SEOUL_GU.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          {searchUrl ? (
            <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sky w-full">
              {gu} 출산축하금 검색
              <ExternalLink size={15} />
            </a>
          ) : null}
          <Field label="결정 메모">
            <textarea
              className="field"
              rows={3}
              value={residence.memo}
              placeholder="확인한 금액, 통화한 담당자, 결정한 이유"
              onChange={(event) => setResidence({ memo: event.target.value })}
            />
          </Field>
        </div>
      </section>

      <div className="mt-7">
        <SectionTitle aside={`${RESEARCHED_AT} 조사`}>분당 vs 서울 비교</SectionTitle>
        <div className="space-y-2.5">
          {COMPARE_ROWS.map((row) => {
            const lean = LEAN_TEXT[row.lean]
            return (
              <article key={row.id} className="card overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-4 pb-2.5 pt-3.5">
                  <h3 className="text-[16px] font-bold">{row.topic}</h3>
                  <span className={`inline-flex h-[22px] flex-none items-center rounded-[7px] px-2 text-[12px] font-semibold ${lean.className}`}>
                    {lean.label}
                  </span>
                </div>
                <dl className="grid grid-cols-2 border-t border-line">
                  <div className="border-r border-line px-4 py-3">
                    <dt className="mb-1 text-[12.5px] font-bold text-sage-deep">분당(성남시)</dt>
                    <dd className="text-[14px] leading-[1.5] text-ink">{row.bundang}</dd>
                  </div>
                  <div className="px-4 py-3">
                    <dt className="mb-1 text-[12.5px] font-bold text-sky-deep">서울</dt>
                    <dd className="text-[14px] leading-[1.5] text-ink">{row.seoul}</dd>
                  </div>
                </dl>
                {row.note ? (
                  <p className="flex items-start gap-1.5 border-t border-line bg-sand/60 px-4 py-2.5 text-[13px] leading-snug text-ink-2">
                    <Info size={14} className="mt-0.5 flex-none" />
                    {row.note}
                  </p>
                ) : null}
              </article>
            )
          })}
        </div>
      </div>

      <div className="mt-7">
        <SectionTitle aside={`${doneCount}/${CHECKPOINTS.length} 확인`}>결정 전 체크포인트</SectionTitle>
        <ul className="card divide-y divide-line">
          {CHECKPOINTS.map((point) => {
            const checked = Boolean(residence.checks[point.id])
            return (
              <li key={point.id}>
                <button
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleResidenceCheck(point.id)}
                  className="flex w-full items-start gap-3 px-4 py-3.5 text-left"
                >
                  <span
                    className={`mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full border-2 text-white transition-colors ${
                      checked ? 'border-sage-deep bg-sage-deep' : 'border-[#c9cfc9]'
                    }`}
                  >
                    {checked ? <Check size={14} strokeWidth={3} /> : null}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[15px] font-semibold leading-snug ${checked ? 'text-ink-3 line-through decoration-1' : 'text-ink'}`}>
                      {point.text}
                    </span>
                    {point.hint ? <span className="mt-0.5 block text-[13px] leading-snug text-ink-3">{point.hint}</span> : null}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="mt-7">
        <SectionTitle>바로 가기</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {RESIDENCE_LINKS.map((link) => (
            <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="btn btn-plain btn-sm">
              {link.label}
              <ExternalLink size={14} />
            </a>
          ))}
        </div>
        <p className="mt-4 px-1 text-[12.5px] leading-relaxed text-ink-3">
          {RESEARCHED_AT}에 조사한 내용이고 일부는 지자체 공식 안내가 아닌 자료에서 확인했어요. 금액과 요건은 신청 전에 120 다산콜(서울),
          031-120(경기), 분당구 행정복지센터에서 다시 확인해 주세요.
        </p>
      </div>
    </div>
  )
}
