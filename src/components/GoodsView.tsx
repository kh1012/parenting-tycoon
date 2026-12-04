import { Check, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatWon, groupChoices, groupGoods, lastGroup, summarize } from '../lib/goods'
import { toggleGoodsBought } from '../lib/store'
import type { AppState, GoodsItem } from '../lib/types'
import { GoodsEditor, PriceSheet } from './GoodsEditor'
import { FilterChip, SectionTitle } from './ui'

interface Props {
  state: AppState
}

type Filter = 'all' | 'todo' | 'bought' | 'noPrice'

type Editing = { mode: 'add' } | { mode: 'edit'; item: GoodsItem } | { mode: 'price'; item: GoodsItem }

function matches(item: GoodsItem, filter: Filter): boolean {
  if (filter === 'todo') return !item.boughtAt
  if (filter === 'bought') return Boolean(item.boughtAt)
  if (filter === 'noPrice') return item.price === null
  return true
}

const EMPTY_TEXT: Record<Filter, string> = {
  all: '아직 용품이 없어요',
  todo: '살 것이 남아 있지 않아요',
  bought: '구매한 용품이 아직 없어요',
  noPrice: '가격을 모두 넣었어요',
}

export function GoodsView({ state }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Editing | null>(null)

  const goods = state.goods
  const summary = useMemo(() => summarize(goods), [goods])
  const groups = useMemo(() => groupGoods(goods.filter((item) => matches(item, filter))), [goods, filter])
  const pct = summary.total === 0 ? 0 : Math.round((summary.bought / summary.total) * 100)

  return (
    <>
      <header className="flex items-center justify-between px-5 pb-2 pt-3">
        <h1 className="text-[22px] font-extrabold tracking-tight">육아용품</h1>
        <span className="text-[13px] text-ink-3">살 것과 산 것</span>
      </header>

      <div className="px-4">
        <section className="hero px-5 pb-4 pt-5">
          <div className="flex items-end justify-between gap-3">
            <p className="text-[40px] font-extrabold leading-none tracking-tight text-ink">
              {summary.bought}
              <span className="ml-1 text-[20px] font-bold tracking-normal text-ink-2">/ {summary.total}개</span>
            </p>
            <p className="pb-0.5 text-right text-[13px] leading-snug text-ink-2">
              구매한 용품
              <br />살 것 {summary.total - summary.bought}개
            </p>
          </div>

          <div className="mt-4">
            <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="구매 진행률">
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <div className="hero-tile min-w-0 rounded-2xl px-3.5 py-3">
              <span className="block text-[12.5px] font-semibold text-ink-2">구매한 금액</span>
              <span className="mt-1 block text-[18px] font-bold leading-tight text-ink">{formatWon(summary.spent)}</span>
            </div>
            <div className="hero-tile min-w-0 rounded-2xl px-3.5 py-3">
              <span className="block text-[12.5px] font-semibold text-ink-2">살 것 금액</span>
              <span className="mt-1 block text-[18px] font-bold leading-tight text-ink">{formatWon(summary.planned)}</span>
            </div>
          </div>

          {summary.noPrice > 0 ? (
            <button
              type="button"
              onClick={() => setFilter('noPrice')}
              className="hero-tile mt-2 flex w-full items-center gap-2 rounded-2xl px-3.5 py-2.5 text-left"
            >
              <span className="min-w-0 flex-1 text-[13.5px] leading-snug text-ink-2">
                가격을 넣지 않은 용품 <b className="font-bold text-ink">{summary.noPrice}개</b>는 금액에 들어가지 않았어요
              </span>
              <ChevronRight size={16} className="flex-none text-ink-3" />
            </button>
          ) : null}
        </section>
      </div>

      <section className="px-4 pt-3" aria-live="polite">
        <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 py-1">
          <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>
            전체 {summary.total}
          </FilterChip>
          <FilterChip active={filter === 'todo'} onClick={() => setFilter('todo')}>
            살 것 {summary.total - summary.bought}
          </FilterChip>
          <FilterChip active={filter === 'bought'} onClick={() => setFilter('bought')}>
            구매함 {summary.bought}
          </FilterChip>
          <FilterChip active={filter === 'noPrice'} onClick={() => setFilter('noPrice')}>
            가격 입력 필요 {summary.noPrice}
          </FilterChip>
        </div>

        {groups.length === 0 ? (
          <div className="card px-5 py-8 text-center">
            <p className="text-[15px] font-semibold text-ink">{EMPTY_TEXT[filter]}</p>
            {filter === 'all' ? <p className="mt-1 text-[13.5px] text-ink-3">아래 + 단추로 살 것을 추가해 보세요.</p> : null}
          </div>
        ) : (
          <div className="space-y-5">
            {groups.map(({ group, items }) => {
              const all = goods.filter((item) => item.group === group)
              return (
                <div key={group}>
                  <SectionTitle aside={`구매 ${all.filter((item) => item.boughtAt).length} / ${all.length}`}>{group}</SectionTitle>
                  <ul className="card divide-y divide-line">
                    {items.map((item) => (
                      <GoodsRow
                        key={item.id}
                        item={item}
                        onEdit={() => setEditing({ mode: 'edit', item })}
                        onPrice={() => setEditing({ mode: 'price', item })}
                      />
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        )}
        {/* 마지막 줄의 가격 단추가 + 단추에 가리지 않게 비워 둔다 */}
        <div className="h-14" aria-hidden="true" />
      </section>

      <button
        type="button"
        className="fab grid h-14 w-14 place-items-center rounded-full bg-sage-fill text-on-fill"
        aria-label="용품 추가"
        onClick={() => setEditing({ mode: 'add' })}
      >
        <Plus size={26} />
      </button>

      {editing?.mode === 'price' ? (
        <PriceSheet key={editing.item.id} item={editing.item} onClose={() => setEditing(null)} />
      ) : editing ? (
        <GoodsEditor
          key={editing.mode === 'edit' ? editing.item.id : 'new'}
          item={editing.mode === 'edit' ? editing.item : undefined}
          groups={groupChoices(goods)}
          defaultGroup={lastGroup(goods)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  )
}

function GoodsRow({ item, onEdit, onPrice }: { item: GoodsItem; onEdit: () => void; onPrice: () => void }) {
  const bought = Boolean(item.boughtAt)
  return (
    <li className="flex items-center gap-1 px-4 py-3">
      <button
        type="button"
        className="check"
        aria-pressed={bought}
        aria-label={bought ? `${item.name} 구매 표시 취소` : `${item.name} 구매 표시`}
        onClick={() => toggleGoodsBought(item.id)}
      >
        <span className="check-ring">{bought ? <Check size={17} strokeWidth={3} /> : null}</span>
      </button>

      <button type="button" className="min-w-0 flex-1 py-0.5 text-left" aria-label={`${item.name} 수정`} onClick={onEdit}>
        <span className={`block text-[16px] font-semibold leading-snug ${bought ? 'text-ink-3 line-through decoration-1' : 'text-ink'}`}>
          {item.name}
        </span>
        {item.note ? <span className="mt-0.5 block text-[13.5px] leading-snug text-ink-3">{item.note}</span> : null}
      </button>

      <button
        type="button"
        onClick={onPrice}
        aria-label={item.price === null ? `${item.name} 가격 입력` : `${item.name} 가격 ${formatWon(item.price)}, 고치기`}
        className={`-mr-1 flex min-h-[40px] flex-none items-center rounded-xl px-2.5 text-[14px] font-semibold tabular-nums ${
          item.price === null ? 'bg-amber-soft text-amber-ink' : 'bg-sand text-ink'
        }`}
      >
        {item.price === null ? '가격 입력' : formatWon(item.price)}
      </button>
    </li>
  )
}
