import { useState } from 'react'
import { useStore } from '../../store'
import { timeAgo } from '../../dates'
import { t } from '../../strings'
import Sheet from '../Sheet'

/** Faris only: SMS the parser couldn't read, to send to Claude. */
export default function UnparsedSheet({ onClose }: { onClose: () => void }) {
  const { data } = useStore()
  const [copied, setCopied] = useState('')
  const items = Object.values(data.Unparsed).filter((u) => !u.resolved).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
  return (
    <Sheet title={t.sms.unparsedTitle} onClose={onClose}>
      <p className="muted small">{t.sms.unparsedHint}</p>
      {items.map((u) => (
        <div key={u.id} className="card raw-sms">
          <p dir="auto">{u.raw}</p>
          <div className="row">
            <span className="muted tiny grow">{timeAgo(u.receivedAt)}</span>
            <button className="secondary-button" onClick={() => navigator.clipboard.writeText(u.raw).then(() => setCopied(u.id))}>
              {copied === u.id ? t.sms.copied : t.sms.copy}
            </button>
          </div>
        </div>
      ))}
    </Sheet>
  )
}
