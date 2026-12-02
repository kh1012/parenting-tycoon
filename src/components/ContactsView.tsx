import { Pencil, Phone, Plus } from 'lucide-react'
import { PUBLIC_NUMBERS } from '../data/residence'
import { telHref } from '../lib/platform'
import { newContact, setQuickMemo } from '../lib/store'
import type { AppState, Contact } from '../lib/types'
import { SectionTitle } from './ui'

interface Props {
  state: AppState
  onEditContact: (contact: Contact) => void
}

export function ContactsView({ state, onEditContact }: Props) {
  return (
    <div className="px-4 pt-3">
      <header className="px-1 pb-3">
        <h1 className="text-[22px] font-extrabold tracking-tight">연락처 · 긴급 메모</h1>
        <p className="mt-0.5 text-[13.5px] text-ink-2">출산 직후 바로 걸 번호를 미리 넣어 두세요.</p>
      </header>

      <section className="card p-4">
        <label className="block">
          <span className="mb-1.5 block text-[14px] font-bold">긴급 메모</span>
          <textarea
            className="field"
            rows={4}
            value={state.quickMemo}
            placeholder={'출산 병원 분만실 번호, 조리원 계약 번호,\n보호자 연락처, 주차 정보 등'}
            onChange={(event) => setQuickMemo(event.target.value)}
          />
        </label>
        <p className="mt-1.5 text-[12.5px] text-ink-3">쓰는 대로 이 기기에 저장돼요.</p>
      </section>

      <div className="mt-6">
        <SectionTitle>예약한 업체 · 기관</SectionTitle>
        <div className="space-y-2.5">
          {state.contacts.map((contact) => {
            const tel = telHref(contact.phone)
            return (
              <article key={contact.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-sage-deep">{contact.label || '연락처'}</p>
                    <p className="mt-0.5 truncate text-[17px] font-bold">
                      {contact.name || (contact.phone ? contact.phone : '아직 비어 있어요')}
                    </p>
                    {contact.name && contact.phone ? <p className="text-[14.5px] text-ink-2">{contact.phone}</p> : null}
                  </div>
                  <button
                    type="button"
                    className="grid h-11 w-11 flex-none place-items-center rounded-full bg-sand text-ink-2"
                    aria-label={`${contact.label} 수정`}
                    onClick={() => onEditContact(contact)}
                  >
                    <Pencil size={17} />
                  </button>
                </div>
                {contact.memo ? (
                  <p className="mt-2.5 whitespace-pre-wrap rounded-xl bg-sand px-3 py-2.5 text-[14px] leading-[1.5] text-ink">
                    {contact.memo}
                  </p>
                ) : null}
                <div className="mt-3">
                  {tel ? (
                    <a href={tel} className="btn btn-primary w-full">
                      <Phone size={17} />
                      전화 걸기
                    </a>
                  ) : (
                    <button type="button" className="btn btn-soft w-full" onClick={() => onEditContact(contact)}>
                      <Plus size={17} />
                      번호 넣기
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
        <button type="button" className="btn btn-plain mt-2.5 w-full" onClick={() => onEditContact(newContact())}>
          <Plus size={17} />
          연락처 추가
        </button>
      </div>

      <div className="mt-7">
        <SectionTitle>공공 상담 번호</SectionTitle>
        <ul className="card divide-y divide-line">
          {PUBLIC_NUMBERS.map((item) => (
            <li key={item.phone}>
              <a href={telHref(item.phone) ?? undefined} className="flex min-h-[60px] items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{item.label}</span>
                  <span className="block truncate text-[13px] text-ink-3">{item.note}</span>
                </span>
                <span className="flex flex-none items-center gap-1.5 text-[15px] font-bold text-sage-deep">
                  <Phone size={15} />
                  {item.phone}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
