import { useEffect, useState } from 'react'
import { api, ApiError, type Names, type Session, type User } from '../api'
import { t } from '../strings'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok']

export default function Login({ onLogin }: { onLogin: (s: Session) => void }) {
  const [names, setNames] = useState<Names | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.names().then(setNames).catch((e) => setError(message(e)))
  }, [])

  async function submit() {
    if (!user || pin.length < 4 || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await api.login(user, pin)
      onLogin({ token: res.token, user, names: res.names })
    } catch (e) {
      setError(message(e))
      setPin('')
    } finally {
      setBusy(false)
    }
  }

  function press(k: string) {
    if (k === 'del') setPin((p) => p.slice(0, -1))
    else if (k === 'ok') submit()
    else if (pin.length < 6) setPin((p) => p + k)
  }

  if (!user) {
    return (
      <div className="login">
        <img className="login-logo" src={`${import.meta.env.BASE_URL}icons/favicon.svg`} alt="" width={96} height={96} />
        <h1>{t.appName}</h1>
        <p className="muted">{t.login.whoAreYou}</p>
        {names ? (
          <div className="who">
            <button className="big-button" onClick={() => setUser('her')}>{names.herName}</button>
            <button className="big-button" onClick={() => setUser('faris')}>{names.farisName}</button>
          </div>
        ) : (
          <p className="muted">{error || t.loading}</p>
        )}
      </div>
    )
  }

  const name = user === 'her' ? names?.herNickname || names?.herName || '' : names?.farisName || ''
  return (
    <div className="login">
      <h2>{t.login.enterPin(name)}</h2>
      <div className="pin-dots" aria-label={`${pin.length} digits`}>
        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={i < pin.length ? 'dot filled' : 'dot'} />)}
      </div>
      <p className="error" role="alert">{error}</p>
      <div className="keypad">
        {KEYS.map((k) => (
          <button
            key={k}
            className={k === 'ok' ? 'key key-ok' : 'key'}
            onClick={() => press(k)}
            disabled={busy || (k === 'ok' && pin.length < 4)}
            aria-label={k === 'del' ? t.login.delete : k === 'ok' ? t.login.enter : k}
          >
            {k === 'del' ? '⌫' : k === 'ok' ? (busy ? '…' : '✓') : k}
          </button>
        ))}
      </div>
      <button className="link-button" onClick={() => { setUser(null); setPin(''); setError('') }}>{t.login.back}</button>
    </div>
  )
}

function message(e: unknown) {
  const code = e instanceof ApiError ? e.code : 'offline'
  if (code === 'wrong_pin') return t.login.wrongPin
  if (code === 'locked') return t.login.locked
  if (code === 'not_configured') return t.login.notConfigured
  return t.login.offline
}
