import { useStore } from '../../store'
import { useMoney } from '../../useMoney'
import { todayCairo } from '../../dates'
import { t } from '../../strings'
import Sheet from '../Sheet'
import Icon from '../Icon'

/** "احمد ا******* م****" -> "احمد ا. م." (same as the parser's display name) */
function shortName(pattern: string) {
  return pattern.split(' ').filter((w) => w.replace(/\*/g, '')).map((w, i) => (i > 0 && w.includes('*') ? w.replace(/\*+/g, '').charAt(0) + '.' : w)).join(' ')
}

export default function RulesSheet({ onClose }: { onClose: () => void }) {
  const { data, remove, session } = useStore()
  const { byId } = useMoney(todayCairo().slice(0, 7))
  const rules = Object.values(data.Rules).sort((a, b) => a.pattern.localeCompare(b.pattern))
  return (
    <Sheet title={t.sms.rulesTitle} onClose={onClose}>
      {rules.length === 0 ? <p className="muted">{t.sms.noRules}</p> : (
        <ul className="plain-list">
          {rules.map((r) => {
            const c = byId.get(r.categoryId)
            return (
              <li key={r.id} className="list-line">
                <span className="grow"><bdi>{shortName(r.pattern)}</bdi> → {c ? `${c.emoji} ${c.name}` : '?'}</span>
                {session.user === 'her' && <button className="icon-button" aria-label={t.delete} onClick={() => confirm(t.sms.deleteRule) && remove('Rules', r.id)}><Icon name="trash" /></button>}
              </li>
            )
          })}
        </ul>
      )}
    </Sheet>
  )
}
