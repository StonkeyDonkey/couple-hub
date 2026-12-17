import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, authed, loadSession, saveSession, type Session } from './api'
import { idbClear } from './db'
import { StoreProvider, useStore } from './store'
import Login from './screens/Login'
import Home from './screens/Home'
import Us, { type UsSection } from './screens/Us'
import MoodCalendar from './screens/MoodCalendar'
import Todos from './screens/Todos'
import Money from './screens/Money'
import Read from './screens/Read'
import Watch from './screens/Watch'
import TabBar, { type Tab } from './components/TabBar'
import { connectPush, disconnectPush, pushState } from './push'
import { t } from './strings'

export default function App() {
  const [session, setSession] = useState<Session | null>(loadSession)

  const logout = useCallback(() => {
    const s = loadSession()
    if (s) disconnectPush(authed(s.token)).catch(() => {}).then(() => api.logout(s.token)).catch(() => {})
    saveSession(null)
    idbClear().catch(() => {})
    setSession(null)
  }, [])

  // Check the saved token is still valid when the app opens.
  useEffect(() => {
    if (!session) return
    api.me(session.token).catch((e) => {
      if (e instanceof ApiError && e.code === 'unauthorized') logout()
    })
  }, [])

  function login(s: Session) {
    saveSession(s)
    setSession(s)
  }

  if (!session) return <Login onLogin={login} />

  return (
    <StoreProvider session={session} onUnauthorized={logout}>
      <Shell onLogout={logout} />
    </StoreProvider>
  )
}

function Shell({ onLogout }: { onLogout: () => void }) {
  const { session, toast, api } = useStore()
  const [tab, setTab] = useState<Tab>('home')
  const [calendar, setCalendar] = useState(false)
  const [usSection, setUsSection] = useState<UsSection>('board')

  useEffect(() => {
    if (pushState() === 'on') connectPush(api).catch(() => {})
  }, [api])

  function changeTab(next: Tab) {
    setCalendar(false)
    setTab(next)
    window.scrollTo(0, 0)
  }

  let screen
  if (tab === 'home' && calendar) screen = <MoodCalendar onBack={() => setCalendar(false)} />
  else if (tab === 'home') screen = <Home onOpenCalendar={() => { setCalendar(true); window.scrollTo(0, 0) }} onOpenUs={(s: UsSection = 'board') => { setUsSection(s); changeTab('us') }} onOpenMoney={() => changeTab('money')} onOpenRead={() => changeTab('read')} onOpenWatch={() => changeTab('watch')} onLogout={onLogout} />
  else if (tab === 'us') screen = <Us section={usSection} onSection={setUsSection} />
  else if (tab === 'money') screen = <Money />
  else if (tab === 'read') screen = <Read />
  else if (tab === 'watch') screen = <Watch />
  // Faris sees her to-do under "Her" (read-only); she has it as her own tab.
  else if (tab === 'todo' || tab === 'her') screen = <Todos />
  else screen = <p className="soon">{t.comingSoon}</p>

  return (
    <div className="app">
      <main className="screen">{screen}</main>
      {toast && <div className="toast" role="status">{toast}</div>}
      <TabBar user={session.user} tab={tab} onChange={changeTab} />
    </div>
  )
}
