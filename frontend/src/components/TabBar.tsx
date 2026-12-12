import type { User } from '../api'
import { t } from '../strings'

export type Tab = 'home' | 'us' | 'money' | 'read' | 'watch' | 'todo' | 'her'

const ICONS: Record<Tab, string> = { home: '🏠', us: '💞', money: '💰', read: '📚', watch: '📺', todo: '✅', her: '🌸' }

export default function TabBar({ user, tab, onChange }: { user: User; tab: Tab; onChange: (t: Tab) => void }) {
  // Faris has no to-do of his own; her to-do (and later other bits) sit under "Her".
  const tabs: Tab[] = user === 'her'
    ? ['home', 'us', 'money', 'read', 'watch', 'todo']
    : ['home', 'us', 'money', 'read', 'watch', 'her']
  return (
    <nav className="tabbar">
      {tabs.map((id) => (
        <button key={id} className={id === tab ? 'tab active' : 'tab'} onClick={() => onChange(id)}>
          <span className="tab-icon" aria-hidden>{ICONS[id]}</span>
          <span className="tab-label">{t.tabs[id]}</span>
        </button>
      ))}
    </nav>
  )
}
