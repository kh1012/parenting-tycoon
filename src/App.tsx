import { useCallback, useEffect, useState } from 'react'
import { ContactEditor } from './components/ContactEditor'
import { ContactsView } from './components/ContactsView'
import { GoodsView } from './components/GoodsView'
import { InstallBanner, InstallSheet } from './components/InstallGuide'
import { ResidenceView } from './components/ResidenceView'
import { SettingsView } from './components/SettingsView'
import { type Tab, TabBar } from './components/TabBar'
import { TodoView } from './components/TodoView'
import { UpdateToast } from './components/UpdateToast'
import { ageInfo, todayYmd } from './lib/date'
import { isStandalone } from './lib/platform'
import { dismissInstall, useAppState } from './lib/store'
import { useUpdateReady } from './lib/sw'
import type { Contact } from './lib/types'

export default function App() {
  const state = useAppState()
  const [tab, setTab] = useState<Tab>('todo')
  const [today, setToday] = useState(() => todayYmd())
  const [standalone] = useState(() => isStandalone())
  const [editingContact, setEditingContact] = useState<Contact | null>(null)
  const [installOpen, setInstallOpen] = useState(false)
  const updateReady = useUpdateReady()

  // 앱을 다시 열었을 때 날짜가 바뀌었으면 D-Day 와 기한을 새로 계산한다
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') setToday(todayYmd())
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  // 홈 화면 앱의 저장 내용이 브라우저 정리로 지워지지 않게 요청한다
  useEffect(() => {
    void navigator.storage?.persist?.().catch(() => undefined)
  }, [])

  const changeTab = useCallback((next: Tab) => {
    setTab(next)
    window.scrollTo(0, 0)
  }, [])

  const closeContact = useCallback(() => setEditingContact(null), [])
  const closeInstall = useCallback(() => setInstallOpen(false), [])

  const age = ageInfo(state.profile.birthDate, today)

  return (
    <>
      <div className="notch-cover" aria-hidden="true" />
      <main className="app-shell">
        {tab === 'todo' ? (
          <>
            {!standalone && !state.installDismissed ? (
              <div className="pt-3">
                <InstallBanner onOpen={() => setInstallOpen(true)} onDismiss={() => dismissInstall()} />
              </div>
            ) : null}
            <TodoView
              state={state}
              today={today}
              age={age}
              onEditContact={setEditingContact}
              onOpenResidence={() => changeTab('residence')}
              onOpenSettings={() => changeTab('settings')}
            />
          </>
        ) : null}
        {tab === 'goods' ? <GoodsView state={state} /> : null}
        {tab === 'contacts' ? <ContactsView state={state} onEditContact={setEditingContact} /> : null}
        {tab === 'residence' ? <ResidenceView state={state} /> : null}
        {tab === 'settings' ? (
          <SettingsView
            state={state}
            standalone={standalone}
            updateReady={updateReady}
            onOpenInstall={() => setInstallOpen(true)}
          />
        ) : null}
      </main>

      {updateReady ? <UpdateToast withFab={tab === 'todo' || tab === 'goods'} /> : null}
      <TabBar tab={tab} onChange={changeTab} />

      {editingContact ? (
        <ContactEditor
          key={editingContact.id}
          contact={editingContact}
          exists={state.contacts.some((contact) => contact.id === editingContact.id)}
          onClose={closeContact}
        />
      ) : null}
      {installOpen ? <InstallSheet onClose={closeInstall} /> : null}
    </>
  )
}
