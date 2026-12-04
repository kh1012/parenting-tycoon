import { ListTodo, Phone, Scale, Settings, ShoppingBag } from 'lucide-react'

export type Tab = 'todo' | 'goods' | 'contacts' | 'residence' | 'settings'

const TABS: { id: Tab; label: string; icon: typeof ListTodo }[] = [
  { id: 'todo', label: '할 일', icon: ListTodo },
  { id: 'goods', label: '용품', icon: ShoppingBag },
  { id: 'contacts', label: '연락처', icon: Phone },
  { id: 'residence', label: '전입지', icon: Scale },
  { id: 'settings', label: '설정', icon: Settings },
]

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav className="tabbar" aria-label="화면 이동">
      <div className="tabbar-inner">
        {TABS.map((item) => {
          const active = item.id === tab
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onChange(item.id)}
              className={`flex flex-col items-center justify-center gap-1 ${active ? 'text-sage-deep' : 'text-ink-3'}`}
            >
              <Icon size={23} strokeWidth={active ? 2.4 : 2} />
              <span className={`text-[11.5px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
