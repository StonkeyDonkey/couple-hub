import type { Session } from '../api'
import { t } from '../strings'

export default function Home({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const name = session.user === 'her' ? session.names.herNickname || session.names.herName : session.names.farisName
  const standalone = window.matchMedia('(display-mode: standalone)').matches
  return (
    <div className="home">
      <h1>{t.home.hello(name)}</h1>
      <div className="card">
        <p>{t.home.loggedIn}</p>
        {!standalone && <p className="muted">{t.home.installTip}</p>}
      </div>
      <button className="link-button" onClick={onLogout}>{t.logout}</button>
    </div>
  )
}
