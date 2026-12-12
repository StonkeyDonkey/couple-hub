import { useState } from 'react'
import { useStore } from '../../store'
import { formatEGP, openWithdrawals, txTitle } from '../../money'
import { formatDay } from '../../dates'
import { t } from '../../strings'
import type { Transaction } from '../../types'
import Sheet from '../Sheet'
import SplitSheet from './SplitSheet'

export default function WalletSheet({ onClose }: { onClose: () => void }) {
  const { data, session } = useStore()
  const [splitting, setSplitting] = useState<Transaction | null>(null)
  if (splitting) return <SplitSheet parent={splitting} onClose={() => setSplitting(null)} />
  const open = openWithdrawals(Object.values(data.Transactions))
  return (
    <Sheet title={t.sms.walletTitle} onClose={onClose}>
      {open.length === 0 ? <p className="muted">{t.sms.walletEmpty}</p> : (
        <ul className="plain-list">
          {open.map(({ tx, remaining }) => (
            <li key={tx.id} className="list-line">
              <span className="grow">
                <strong>{t.sms.remaining(formatEGP(remaining))}</strong>
                <span className="muted tiny block">{formatEGP(tx.amount)} · {formatDay(tx.date)}{txTitle(tx) ? ` · ${txTitle(tx)}` : ''}</span>
              </span>
              {session.user === 'her' && <button className="primary-button" onClick={() => setSplitting(tx)}>{t.sms.split}</button>}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
