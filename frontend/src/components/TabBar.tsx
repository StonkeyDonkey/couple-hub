import type { User } from '../api'
import { t } from '../strings'
import Icon, { type IconName } from './Icon'

export type Tab = 'home' | 'us' | 'money' | 'read' | 'watch' | 'todo' | 'her'

const ICONS: Record<Tab, IconName> = { home: 'home', us: 'heart', money: 'wallet', read: 'book', watch: 'tv', todo: 'checklist', her: 'flower' }

export default function TabBar({ user, tab, onChange }: { user: User; tab: Tab; onChange: (t: Tab) => void }) {
  // Faris has no to-do of his own; her to-do (and later other bits) sit under "Her".
  const tabs: Tab[] = user === 'her'
    ? ['home', 'us', 'money', 'read', 'watch', 'todo']
    : ['home', 'us', 'money', 'read', 'watch', 'her']
  return (
    <nav className="tabbar">
      {tabs.map((id) => (
        <button key={id} className={id === tab ? 'tab active' : 'tab'} aria-current={id === tab ? 'page' : undefined} onClick={() => onChange(id)}>
          <span className="tab-icon"><Icon name={ICONS[id]} size={24} /></span>
          <span className="tab-label">{t.tabs[id]}</span>
        </button>
      ))}
    </nav>
  )
}
