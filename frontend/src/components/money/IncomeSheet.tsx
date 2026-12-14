import { useState } from 'react'
import { useStore } from '../../store'
import { useMoney } from '../../useMoney'
import { formatEGP, parseAmount } from '../../money'
import { newId } from '../../api'
import { t } from '../../strings'
import Sheet from '../Sheet'
import Icon from '../Icon'

/** Add income for a month and see/delete what's there. */
export default function IncomeSheet({ month, onClose }: { month: string; onClose: () => void }) {
  const { save, remove, session } = useStore()
  const { income } = useMoney(month)
  const canEdit = session.user === 'her'
  const [amount, setAmount] = useState('')
  const [source, setSource] = useState(t.money.incomeSources[0])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  function add() {
    const n = parseAmount(amount)
    if (!(n > 0)) { setError(t.money.invalidAmount); return }
    save('Income', { id: newId(), month, amount: n, source, note: note.trim() })
    setAmount(''); setNote(''); setError('')
  }

  return (
    <Sheet title={t.money.incomeList} onClose={onClose}>
      {income.length === 0 ? <p className="muted">{t.money.noIncome}</p> : (
        <ul className="plain-list">
          {income.map((i) => (
            <li key={i.id} className="list-line">
              <span className="grow"><strong>{formatEGP(i.amount)}</strong> · {i.source}{i.note ? ` · ${i.note}` : ''}</span>
              {canEdit && <button className="icon-button" aria-label={t.delete} onClick={() => confirm(t.money.deleteIncome) && remove('Income', i.id)}><Icon name="trash" /></button>}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <>
          <h3 className="sub-title">{t.money.newIncome}</h3>
          <label className="label">{t.money.amount}
            <input className="input amount-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
          </label>
          <div className="label">{t.money.source}</div>
          <div className="chips">
            {t.money.incomeSources.map((s) => <button key={s} className={s === source ? 'chip active' : 'chip'} onClick={() => setSource(s)}>{s}</button>)}
          </div>
          <label className="label">{t.money.note}
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </label>
          <p className="error" role="alert">{error}</p>
          <button className="primary-button wide" onClick={add}>{t.money.addIncome}</button>
        </>
      )}
    </Sheet>
  )
}
