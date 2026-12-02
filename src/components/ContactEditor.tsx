import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { removeContact, saveContact } from '../lib/store'
import type { Contact } from '../lib/types'
import { Sheet } from './Sheet'
import { Field } from './ui'

interface Props {
  contact: Contact
  /** 이미 저장된 연락처인지. 새로 추가하는 중이면 false */
  exists: boolean
  onClose: () => void
}

export function ContactEditor({ contact, exists, onClose }: Props) {
  const custom = contact.kind === 'custom'
  const [label, setLabel] = useState(contact.label)
  const [name, setName] = useState(contact.name)
  const [phone, setPhone] = useState(contact.phone)
  const [memo, setMemo] = useState(contact.memo)

  const canSave = custom ? label.trim() !== '' : true

  function save() {
    if (!canSave) return
    saveContact({
      ...contact,
      label: custom ? label.trim() : contact.label,
      name: name.trim(),
      phone: phone.trim(),
      memo: memo.trim(),
    })
    onClose()
  }

  return (
    <Sheet title={custom ? (exists ? '연락처 수정' : '연락처 추가') : contact.label} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        {custom ? (
          <Field label="구분">
            <input
              className="field"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="예: 출산 병원, 소아과"
              maxLength={30}
            />
          </Field>
        ) : null}
        <Field label="업체 · 담당자 이름">
          <input
            className="field"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="예: OO산후조리원 김실장"
            maxLength={40}
          />
        </Field>
        <Field label="전화번호">
          <input
            className="field"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="010-0000-0000"
            maxLength={20}
          />
        </Field>
        <Field label="메모">
          <textarea
            className="field"
            rows={3}
            value={memo}
            onChange={(event) => setMemo(event.target.value)}
            placeholder="계약 번호, 입실 시간, 잔금, 통화 내용 등"
          />
        </Field>
        <div className="flex gap-2 pt-1">
          {custom && exists ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                removeContact(contact.id)
                onClose()
              }}
            >
              <Trash2 size={15} />
              삭제
            </button>
          ) : null}
          <button type="submit" className="btn btn-primary flex-1" disabled={!canSave}>
            저장
          </button>
        </div>
      </form>
    </Sheet>
  )
}
