import { useEffect, useState } from 'react'
import { api, ApiError, loadSession, saveSession, type Session } from './api'
import Login from './screens/Login'
import Home from './screens/Home'
import TabBar, { type Tab } from './components/TabBar'
import { t } from './strings'

export default function App() {
  const [session, setSession] = useState<Session | null>(loadSession)
  const [tab, setTab] = useState<Tab>('home')

  // Check the saved token is still valid (and refresh names) when the app opens.
  useEffect(() => {
    if (!session) return
    api.me(session.token)
      .then((me) => {
        const next = { ...session, names: me.names }
        saveSession(next)
        setSession(next)
      })
      .catch((e) => {
        if (e instanceof ApiError && e.code === 'unauthorized') logout()
      })
  }, [])

  function login(s: Session) {
    saveSession(s)
    setSession(s)
    setTab('home')
  }

  function logout() {
    if (session) api.logout(session.token).catch(() => {})
    saveSession(null)
    setSession(null)
  }

  if (!session) return <Login onLogin={login} />

  return (
    <div className="app">
      <main className="screen">
        {tab === 'home' ? <Home session={session} onLogout={logout} /> : <p className="soon">{t.comingSoon}</p>}
      </main>
      <TabBar user={session.user} tab={tab} onChange={setTab} />
    </div>
  )
}
