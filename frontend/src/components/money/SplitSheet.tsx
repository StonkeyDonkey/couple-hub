import { useState } from 'react'
import { useStore } from '../../store'
import { useMoney } from '../../useMoney'
import { formatEGP, openWithdrawals, parseAmount } from '../../money'
import { todayCairo } from '../../dates'
import { ApiError } from '../../api'
import { t } from '../../strings'
import type { Transaction } from '../../types'
import Sheet from '../Sheet'

type Part = { categoryId: string; amount: string; note: string }

/** "300 food, 200 transport": turns part of a cash withdrawal into expenses. */
export default function SplitSheet({ parent, onClose }: { parent: Transaction; onClose: () => void }) {
  const { data, api, syncNow, showToast } = useStore()
  const { categories } = useMoney(todayCairo().slice(0, 7))
  const remaining = openWithdrawals(Object.values(data.Transactions)).find((w) => w.tx.id === parent.id)?.remaining ?? 0
  const [parts, setParts] = useState<Part[]>([{ categoryId: '', amount: '', note: '' }])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const choices = categories.filter((c) => !c.system && !c.archived)

  const total = parts.reduce((s, p) => s + (parseAmount(p.amount) || 0), 0)
  const left = Math.round((remaining - total) * 100) / 100
  const update = (i: number, patch: Partial<Part>) => { setParts(parts.map((p, j) => (j === i ? { ...p, ...patch } : p))); setError('') }

  async function submit() {
    const filled = parts.filter((p) => p.amount.trim() || p.categoryId)
    if (!filled.length) return
    for (const p of filled) {
      if (!(parseAmount(p.amount) > 0)) { setError(t.money.invalidAmount); return }
      if (!p.categoryId) { setError(t.money.pickCategory); return }
    }
    if (left < 0) { setError(t.sms.tooMuch); return }
    setBusy(true)
    try {
      await api.splitCash(parent.id, filled.map((p) => ({ categoryId: p.categoryId, amount: parseAmount(p.amount), note: p.note.trim() })))
      await syncNow()
      onClose()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'too_much') setError(t.sms.tooMuch)
      else showToast(t.errors.save)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={t.sms.splitTitle(formatEGP(remaining))} onClose={onClose}>
      {parts.map((p, i) => (
        <div key={i} className="split-part">
          <select className="input" value={p.categoryId} onChange={(e) => update(i, { categoryId: e.target.value })} aria-label={t.money.category}>
            <option value="">{t.money.pickCategory}</option>
            {choices.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
          </select>
          <div className="row tight">
            <input className="input" inputMode="decimal" placeholder={t.money.amount} value={p.amount} onChange={(e) => update(i, { amount: e.target.value })} />
            <input className="input" placeholder={t.money.note} value={p.note} maxLength={300} onChange={(e) => update(i, { note: e.target.value })} />
          </div>
        </div>
      ))}
      <button className="link-button" onClick={() => setParts([...parts, { categoryId: '', amount: '', note: '' }])}>{t.sms.addPart}</button>
      <p className={left < 0 ? 'error' : 'muted small'}>{t.sms.splitLeft(formatEGP(left))}</p>
      <p className="error" role="alert">{error}</p>
      <button className="primary-button wide" onClick={submit} disabled={busy}>{t.save}</button>
    </Sheet>
  )
}
