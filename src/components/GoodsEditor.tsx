import { Check, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatWon, parsePrice, priceText } from '../lib/goods'
import { addGoods, removeGoods, setGoodsPrice, updateGoods } from '../lib/store'
import type { GoodsItem } from '../lib/types'
import { Sheet } from './Sheet'
import { Field } from './ui'

/** 가격 입력 칸: 원 단위 숫자. 쓰는 대로 쉼표를 넣고, 아래에 만 단위로 읽은 글을 보여 준다 */
function PriceField({ text, onChange, autoFocus }: { text: string; onChange: (text: string) => void; autoFocus?: boolean }) {
  const value = parsePrice(text)
  // 115 처럼 만원 단위로 넣은 숫자를 원으로 바꿀 수 있을 때만 단추를 켠다
  const canScale = typeof value === 'number' && value > 0 && value < 10_000

  function change(next: string) {
    // 숫자와 쉼표만 있으면 쉼표를 다시 넣는다. "68만" 처럼 쓰는 중인 글은 그대로 둔다
    const parsed = /^[\d,]*$/.test(next) ? parsePrice(next) : undefined
    onChange(typeof parsed === 'number' ? priceText(parsed) : next)
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            className="field field-won"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="done"
            value={text}
            autoFocus={autoFocus}
            onChange={(event) => change(event.target.value)}
            placeholder="예: 38,000"
            aria-label="가격(원)"
            aria-invalid={value === undefined}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[15px] text-ink-3" aria-hidden="true">
            원
          </span>
        </div>
        <button
          type="button"
          className="btn btn-plain flex-none"
          disabled={!canScale}
          aria-label="넣은 숫자를 만원 단위로 바꾸기"
          onClick={() => {
            if (typeof value === 'number') onChange(priceText(value * 10_000))
          }}
        >
          만원
        </button>
      </div>
      <p className={`mt-1.5 text-[12.5px] leading-snug ${value === undefined ? 'text-coral' : 'text-ink-3'}`} role="status">
        {value === undefined
          ? '숫자만 넣어 주세요. 9억 9,999만원까지 넣을 수 있어요.'
          : value === null
            ? '원 단위로 넣어요. 115를 넣고 만원을 누르면 115만원이 돼요. 받은 것은 0을 넣어요.'
            : formatWon(value)}
      </p>
    </div>
  )
}

interface PriceProps {
  item: GoodsItem
  onClose: () => void
}

/** 목록에서 가격을 누르면 뜨는 창: 가격만 넣거나 고친다 */
export function PriceSheet({ item, onClose }: PriceProps) {
  const [text, setText] = useState(priceText(item.price))
  const value = parsePrice(text)

  function save() {
    if (value === undefined) return
    setGoodsPrice(item.id, value)
    onClose()
  }

  return (
    <Sheet title={`${item.name} 가격`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <PriceField text={text} onChange={setText} autoFocus />
        <div className="flex gap-2">
          {item.price !== null ? (
            <button
              type="button"
              className="btn btn-plain"
              onClick={() => {
                setGoodsPrice(item.id, null)
                onClose()
              }}
            >
              가격 지우기
            </button>
          ) : null}
          <button type="submit" className="btn btn-primary flex-1" disabled={value === undefined}>
            저장
          </button>
        </div>
      </form>
    </Sheet>
  )
}

interface EditorProps {
  /** 없으면 새로 추가 */
  item?: GoodsItem
  /** 고를 수 있는 분류(기본 분류 + 직접 만든 분류) */
  groups: string[]
  /** 새로 추가할 때 먼저 골라 둘 분류 */
  defaultGroup: string
  onClose: () => void
}

/** 분류 칩 끝에 붙는 "직접 입력" 을 골랐을 때의 값 */
const CUSTOM = '\u0000custom'

export function GoodsEditor({ item, groups, defaultGroup, onClose }: EditorProps) {
  const [name, setName] = useState(item?.name ?? '')
  const [group, setGroup] = useState(item?.group ?? defaultGroup)
  const [customGroup, setCustomGroup] = useState('')
  const [price, setPrice] = useState(priceText(item?.price ?? null))
  const [note, setNote] = useState(item?.note ?? '')
  const [bought, setBought] = useState(Boolean(item?.boughtAt))
  const [confirming, setConfirming] = useState(false)

  // 삭제 확인은 3초 안에 한 번 더 눌러야 한다
  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(false), 3000)
    return () => clearTimeout(timer)
  }, [confirming])

  // 지금 분류가 칩에 없으면(기본 분류에서 빠진 옛 이름 등) 칩에 더해 보여 준다
  const choices = item && !groups.includes(item.group) ? [...groups, item.group] : groups
  const groupName = group === CUSTOM ? customGroup.trim() : group
  const value = parsePrice(price)
  const canSave = name.trim() !== '' && groupName !== '' && value !== undefined

  function save() {
    if (!canSave || value === undefined) return
    const input = { name: name.trim(), group: groupName, note: note.trim(), price: value }
    if (item) updateGoods(item.id, input, bought)
    else addGoods(input, bought)
    onClose()
  }

  return (
    <Sheet title={item ? '용품 수정' : '용품 추가'} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <Field label="이름">
          <input
            className="field"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="예: 젖병"
            enterKeyHint="done"
            maxLength={60}
          />
        </Field>

        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">분류</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="분류">
            {[...choices, CUSTOM].map((choice) => {
              const active = choice === group
              return (
                <button
                  key={choice}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setGroup(choice)}
                  className={`h-10 rounded-xl border px-3 text-[14px] font-semibold transition-colors ${
                    active ? 'border-transparent bg-sage-soft text-sage-deep ring-2 ring-sage-deep' : 'border-line bg-paper text-ink-2'
                  }`}
                >
                  {choice === CUSTOM ? '직접 입력' : choice}
                </button>
              )
            })}
          </div>
          {group === CUSTOM ? (
            <input
              className="field mt-2"
              value={customGroup}
              onChange={(event) => setCustomGroup(event.target.value)}
              placeholder="새 분류 이름"
              aria-label="새 분류 이름"
              maxLength={20}
            />
          ) : null}
        </div>

        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">가격</span>
          <PriceField text={price} onChange={setPrice} />
        </div>

        <Field label="메모 (선택)">
          <textarea
            className="field"
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="브랜드, 산 곳, 받은 사람 등"
            maxLength={200}
          />
        </Field>

        <button
          type="button"
          role="switch"
          aria-checked={bought}
          onClick={() => setBought(!bought)}
          className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-line bg-paper px-3 text-left"
        >
          <span
            className={`grid h-6 w-6 flex-none place-items-center rounded-full border-2 text-on-fill ${
              bought ? 'border-sage-fill bg-sage-fill' : 'border-rim'
            }`}
          >
            {bought ? <Check size={15} strokeWidth={3} /> : null}
          </span>
          <span className="text-[15px] font-semibold">구매했어요</span>
        </button>

        <div className="flex gap-2 pt-1">
          {item ? (
            <button
              type="button"
              className={`btn ${confirming ? 'btn-danger' : 'btn-plain'}`}
              onClick={() => {
                if (!confirming) {
                  setConfirming(true)
                  return
                }
                removeGoods(item.id)
                onClose()
              }}
            >
              <Trash2 size={15} />
              {confirming ? '한 번 더 누르면 삭제' : '삭제'}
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
