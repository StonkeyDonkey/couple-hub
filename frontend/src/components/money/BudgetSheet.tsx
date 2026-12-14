import { useState } from 'react'
import { useStore } from '../../store'
import { useMoney } from '../../useMoney'
import { formatEGP, parseAmount } from '../../money'
import { monthLabel } from '../../dates'
import { t } from '../../strings'
import Sheet from '../Sheet'
import Icon from '../Icon'

/** One screen to set every category's limit for a month. */
export default function BudgetSheet({ month, onClose, onManageCategories }: { month: string; onClose: () => void; onManageCategories: () => void }) {
  const { save, api, syncNow } = useStore()
  const { categories, budgets, summary } = useMoney(month)
  const current = new Map(budgets.map((b) => [b.categoryId, b.limit]))
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(categories.map((c) => [c.id, current.has(c.id) ? String(current.get(c.id)) : ''])))
  const [error, setError] = useState('')
  const visible = categories.filter((c) => !c.archived || current.has(c.id))

  const total = visible.reduce((s, c) => s + (parseAmount(values[c.id] || '0') || 0), 0)

  async function copyLast() {
    await api.copyBudgets(month)
    await syncNow()
    onClose()
  }

  function submit() {
    for (const c of visible) {
      const raw = (values[c.id] || '').trim()
      if (raw === '' && !current.has(c.id)) continue
      const n = raw === '' ? 0 : parseAmount(raw)
      if (Number.isNaN(n)) { setError(`${c.emoji} ${c.name}: ${t.money.invalidAmount}`); return }
      if (n !== current.get(c.id)) save('Budgets', { month, categoryId: c.id, limit: n })
    }
    onClose()
  }

  return (
    <Sheet title={t.money.limitsFor(monthLabel(month))} onClose={onClose}>
      {budgets.length === 0 && <button className="secondary-button wide" onClick={copyLast}><Icon name="clipboard" />{t.money.copyLast}</button>}
      <p className="muted small">{t.money.income}: {formatEGP(summary.income)} · {t.money.totalLimits}: {formatEGP(total)}</p>
      <ul className="plain-list">
        {visible.map((c) => (
          <li key={c.id} className="list-line">
            <span className="cat-dot" style={{ background: c.color }} aria-hidden>{c.emoji}</span>
            <span className="grow">{c.name}</span>
            <input className="input limit-input" inputMode="decimal" placeholder="0" value={values[c.id] || ''} aria-label={c.name}
              onChange={(e) => { setValues({ ...values, [c.id]: e.target.value }); setError('') }} />
          </li>
        ))}
      </ul>
      <p className="error" role="alert">{error}</p>
      <button className="primary-button wide" onClick={submit}>{t.save}</button>
      <div className="center"><button className="link-button" onClick={onManageCategories}><Icon name="pen" size={16} />{t.money.manageCategories}</button></div>
    </Sheet>
  )
}
