import { useState } from 'react'
import { useStore } from '../../store'
import { useMoney } from '../../useMoney'
import { formatEGP, toSort, txTitle } from '../../money'
import { formatDay, todayCairo } from '../../dates'
import { t } from '../../strings'
import type { Transaction } from '../../types'
import Sheet from '../Sheet'
import CategoryPicker from './CategoryPicker'
import SplitSheet from './SplitSheet'

/** The "To sort" inbox: transfers, withdrawals and possible-cash payments wait here. */
export default function SortInbox({ onClose }: { onClose: () => void }) {
  const { data, session } = useStore()
  const [splitting, setSplitting] = useState<Transaction | null>(null)
  const items = toSort(Object.values(data.Transactions))
  if (splitting) return <SplitSheet parent={splitting} onClose={() => setSplitting(null)} />
  return (
    <Sheet title={t.sms.toSort} onClose={onClose}>
      {items.length === 0 ? <p className="muted center">{t.sms.nothingToSort}</p> : (
        <div className="inbox">
          {items.map((tx) => <SortItem key={tx.id} tx={tx} canEdit={session.user === 'her'} onSplit={() => setSplitting(tx)} />)}
        </div>
      )}
    </Sheet>
  )
}

function SortItem({ tx, canEdit, onSplit }: { tx: Transaction; canEdit: boolean; onSplit: () => void }) {
  const { api, syncNow, showToast } = useStore()
  const { categories } = useMoney(todayCairo().slice(0, 7))
  const [mode, setMode] = useState<'ask' | 'pick'>(tx.maybeCash ? 'ask' : 'pick')
  const [categoryId, setCategoryId] = useState('')
  const name = txTitle(tx)
  // Shops usually stay in one category, so "always" starts ticked for them. Not for people or cash.
  const [always, setAlways] = useState(!!name && !tx.maybeCash && !tx.counterparty)
  const [busy, setBusy] = useState(false)

  async function answer(as: 'cash' | 'keepCash' | 'categorize', cat?: string, rule?: boolean) {
    setBusy(true)
    try {
      await api.review(tx.id, as, cat, rule)
      await syncNow()
    } catch {
      showToast(t.errors.save)
    } finally {
      setBusy(false)
    }
  }

  const who = tx.kind === 'instapay_out' ? t.sms.sentTo(tx.counterpartyDisplay || tx.counterparty) : name
  return (
    <article className="sort-item">
      <div className="sort-head">
        <div className="grow">
          <div className="strong">{tx.kind === 'atm' ? t.sms.tookOut(formatEGP(tx.amount)) : who}</div>
          <div className="muted tiny">{t.sms.kindLabel[tx.kind] || tx.kind} · {formatDay(tx.date)}{tx.time ? ` ${tx.time}` : ''}</div>
        </div>
        {tx.kind !== 'atm' && <div className="tx-amt">{formatEGP(tx.amount)}</div>}
      </div>
      {!canEdit ? null : tx.kind === 'atm' ? (
        <div className="row">
          <button className="primary-button grow" onClick={onSplit} disabled={busy}>{t.sms.splitNow}</button>
          <button className="secondary-button" onClick={() => answer('keepCash')} disabled={busy}>{t.sms.keepCash}</button>
        </div>
      ) : mode === 'ask' ? (
        <>
          <p className="sort-question">{t.sms.cashOrPurchase}</p>
          {name && (
            <label className="check-row">
              <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} />
              <span>{t.sms.alwaysCash(name)}</span>
            </label>
          )}
          <div className="row">
            <button className="primary-button grow" onClick={() => answer('cash', undefined, always)} disabled={busy}>{t.sms.cash}</button>
            <button className="secondary-button grow" onClick={() => { setMode('pick'); setAlways(false) }} disabled={busy}>{t.sms.purchase}</button>
          </div>
        </>
      ) : (
        <>
          <p className="sort-question">{t.sms.whichCategory}</p>
          <CategoryPicker categories={categories.filter((c) => !c.system)} value={categoryId} onChange={setCategoryId} />
          {name && (
            <label className="check-row">
              <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} />
              <span>{t.sms.alwaysPut(name)}</span>
            </label>
          )}
          <button className="primary-button wide" disabled={!categoryId || busy} onClick={() => answer('categorize', categoryId, always)}>{t.sms.done}</button>
        </>
      )}
    </article>
  )
}
