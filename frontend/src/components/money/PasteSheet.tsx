import { useState } from 'react'
import { useStore } from '../../store'
import { t } from '../../strings'
import Sheet from '../Sheet'

export default function PasteSheet({ onClose }: { onClose: () => void }) {
  const { api, syncNow, showToast } = useStore()
  const [text, setText] = useState('')
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true)
    try {
      const r = await api.pasteSms(text)
      setResult(r.status === 'saved' ? (r.needsReview ? t.sms.pasteSavedReview : t.sms.pasteSaved)
        : r.status === 'duplicate' ? t.sms.pasteDuplicate : t.sms.pasteUnparsed)
      if (r.status === 'saved') setText('')
      syncNow()
    } catch {
      showToast(t.errors.save)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={t.sms.pasteTitle} onClose={onClose}>
      <p className="muted small">{t.sms.pasteHint}</p>
      <textarea className="input textarea" dir="auto" rows={6} value={text} onChange={(e) => { setText(e.target.value); setResult('') }} maxLength={2000} autoFocus />
      {result && <p className="strong center" role="status">{result}</p>}
      <button className="primary-button wide" onClick={submit} disabled={!text.trim() || busy}>{t.sms.pasteButton}</button>
    </Sheet>
  )
}
