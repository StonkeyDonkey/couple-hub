import { useState, type MouseEvent } from 'react'
import { useStore } from '../../store'
import { useMoney } from '../../useMoney'
import { formatEGP, parseAmount, txTitle } from '../../money'
import { formatDay, timeAgo, todayCairo } from '../../dates'
import { nameOf } from '../../people'
import { newId } from '../../api'
import { t } from '../../strings'
import type { Transaction } from '../../types'
import Sheet from '../Sheet'
import CategoryPicker from './CategoryPicker'
import { useBurst } from '../Burst'

/** New expense, or one existing transaction: she edits it, Faris reacts and comments. */
export default function ExpenseSheet({ tx: opened, onClose }: { tx: Transaction | null; onClose: () => void }) {
  const { session, data } = useStore()
  // Always show the live copy, so hearts and comments appear as soon as they're added.
  const tx = opened ? data.Transactions[opened.id] ?? null : null
  if (opened && !tx) return null
  if (tx && session.user !== 'her') return <TransactionView tx={tx} onClose={onClose} />
  return <ExpenseForm tx={tx} onClose={onClose} />
}

function ExpenseForm({ tx, onClose }: { tx: Transaction | null; onClose: () => void }) {
  const { save, remove } = useStore()
  const { categories } = useMoney(todayCairo().slice(0, 7))
  const [amount, setAmount] = useState(tx ? String(tx.amount) : '')
  const [categoryId, setCategoryId] = useState(tx?.categoryId ?? '')
  const [merchant, setMerchant] = useState(tx?.merchant ?? '')
  const [note, setNote] = useState(tx?.note ?? '')
  const [date, setDate] = useState(tx?.date ?? todayCairo())
  const [paidCash, setPaidCash] = useState(tx?.kind === 'cash')
  const [showSms, setShowSms] = useState(false)
  const [error, setError] = useState('')
  // From the bank, a split, a fee or a balance check: amount and date are fixed.
  const fixed = !!tx && tx.source !== 'manual'

  function submit() {
    const n = parseAmount(amount)
    if (!(n > 0)) { setError(t.money.invalidAmount); return }
    if (!categoryId) { setError(t.money.pickCategory); return }
    if (fixed) save('Transactions', { id: tx!.id, categoryId, note: note.trim(), ...(tx!.kind !== 'atm' ? { needsReview: false } : {}) })
    else save('Transactions', { id: tx?.id ?? newId(), amount: n, categoryId, merchant: merchant.trim(), note: note.trim(), date, ...(tx ? {} : { kind: paidCash ? 'cash' : 'manual' }) })
    onClose()
  }

  return (
    <Sheet title={tx ? t.money.editExpense : t.money.newExpense} onClose={onClose}>
      {fixed ? (
        <div className="tx-view">
          <div className="tx-amount">{formatEGP(tx!.amount)}</div>
          <div>{txTitle(tx!)}</div>
          <div className="muted small">{t.sms.kindLabel[tx!.kind] || tx!.kind} · {formatDay(tx!.date)}{tx!.time ? ` · ${tx!.time}` : ''}</div>
          {tx!.raw && <button className="link-button" onClick={() => setShowSms(!showSms)}>{t.sms.showSms}</button>}
          {showSms && <p className="raw-sms small" dir="auto">{tx!.raw}</p>}
        </div>
      ) : (
        <label className="label">{t.money.amount}
          <input className="input amount-input" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setError('') }}
            placeholder="0" autoFocus={!tx} />
        </label>
      )}
      <div className="label">{t.money.category}</div>
      <CategoryPicker categories={categories} value={categoryId} onChange={(id) => { setCategoryId(id); setError('') }} />
      {!fixed && (
        <label className="label">{t.money.where}
          <input className="input" value={merchant} onChange={(e) => setMerchant(e.target.value)} maxLength={80} />
        </label>
      )}
      <label className="label">{t.money.note}
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      </label>
      {!fixed && (
        <label className="label">{t.money.date}
          <input className="input" type="date" value={date} max={todayCairo()} onChange={(e) => setDate(e.target.value)} />
        </label>
      )}
      {!tx && (
        <label className="check-row">
          <input type="checkbox" checked={paidCash} onChange={(e) => setPaidCash(e.target.checked)} />
          <span>💵 {t.sms.paidCash}</span>
        </label>
      )}
      <p className="error" role="alert">{error}</p>
      <button className="primary-button wide" onClick={submit}>{t.save}</button>
      {tx && (
        <>
          <Thread tx={tx} />
          <div className="center">
            <button className="danger-button" onClick={() => { if (confirm(t.money.deleteExpense)) { remove('Transactions', tx.id); onClose() } }}>{t.delete}</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

function TransactionView({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { session, react } = useStore()
  const { byId } = useMoney(tx.date.slice(0, 7))
  const cat = byId.get(tx.categoryId)
  const { fire, layer } = useBurst()
  const loved = tx.reactions?.[session.user] === '❤️'
  function heart(e: MouseEvent) {
    if (!loved) fire(e.clientX, e.clientY, '❤️')
    react('Transactions', tx.id, '❤️')
  }
  return (
    <Sheet title={t.money.editExpense} onClose={onClose}>
      {layer}
      <div className="tx-view">
        <div className="tx-amount">{formatEGP(tx.amount)}</div>
        <div className="strong">{cat ? `${cat.emoji} ${cat.name}` : t.money.uncategorized}</div>
        {tx.merchant && <div>{tx.merchant}</div>}
        {tx.note && <div className="muted">“{tx.note}”</div>}
        {!tx.merchant && txTitle(tx) && <div>{txTitle(tx)}</div>}
        <div className="muted small">{formatDay(tx.date)}{tx.time ? ` · ${tx.time}` : ''} · {t.sms.kindLabel[tx.kind] || tx.kind}</div>
      </div>
      <div className="center">
        <button className={loved ? 'reaction picked' : 'reaction'} onClick={heart} aria-pressed={loved}>❤️</button>
      </div>
      <Thread tx={tx} />
    </Sheet>
  )
}

function Thread({ tx }: { tx: Transaction }) {
  const { session, names, comment } = useStore()
  const [text, setText] = useState('')
  const send = () => { if (text.trim()) { comment('Transactions', tx.id, text); setText('') } }
  const hearts = Object.entries(tx.reactions || {})
  return (
    <div className="tx-thread">
      <div className="label">{t.money.comments}{hearts.length > 0 && <span> · {hearts.map(([u, e]) => `${e} ${nameOf(u as 'her' | 'faris', names)}`).join(', ')}</span>}</div>
      <div className="thread">
        {(tx.comments || []).map((c) => (
          <div key={c.id} className={c.user === session.user ? 'bubble mine' : 'bubble'}>
            <div>{c.text}</div>
            <div className="bubble-meta">{c.user === session.user ? t.us.you : nameOf(c.user, names)} · {timeAgo(c.at)}</div>
          </div>
        ))}
      </div>
      <div className="row">
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t.money.comment} maxLength={1000}
          onKeyDown={(e) => e.key === 'Enter' && send()} />
        <button className="primary-button" onClick={send} disabled={!text.trim()}>{t.us.send}</button>
      </div>
    </div>
  )
}
