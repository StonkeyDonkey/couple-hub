import { useState } from 'react'
import { useStore } from '../../store'
import { formatEGP, lastKnownBalance, parseAmount } from '../../money'
import { formatDay } from '../../dates'
import { t } from '../../strings'
import Sheet from '../Sheet'

export default function BalanceSheet({ onClose }: { onClose: () => void }) {
  const { data, api, syncNow, showToast } = useStore()
  const last = lastKnownBalance(Object.values(data.Transactions))
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    const n = parseAmount(value)
    if (Number.isNaN(n)) { setError(t.money.invalidAmount); return }
    setBusy(true)
    try {
      await api.balanceCheck(n)
      await syncNow()
      showToast(t.sms.balanceSaved)
      onClose()
    } catch {
      showToast(t.errors.save)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={t.sms.balanceTitle} onClose={onClose}>
      <p className="muted small">{t.sms.balanceHint}</p>
      <p>{t.sms.lastBalance}: <strong>{last ? formatEGP(last.balanceAfter!) : t.sms.noBalance}</strong>
        {last && <span className="muted small"> ({t.sms.balanceAsOf(formatDay(last.date))})</span>}</p>
      <input className="input amount-input" inputMode="decimal" value={value} onChange={(e) => { setValue(e.target.value); setError('') }} placeholder="0" autoFocus />
      <p className="error" role="alert">{error}</p>
      <button className="primary-button wide" onClick={submit} disabled={!value.trim() || busy}>{t.save}</button>
    </Sheet>
  )
}
