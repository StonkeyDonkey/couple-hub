import { useState } from 'react'
import { t } from '../strings'
import type { LoveKind } from '../api'
import Sheet from './Sheet'

const KINDS: LoveKind[] = ['heart', 'hug', 'kiss', 'hold', 'kissYou', 'miss']

/** The heart button's menu: a few ready-made love messages, or one you type yourself. */
export default function LoveSheet({ onSend, onClose }: { onSend: (kind: LoveKind, text?: string) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  function send(kind: LoveKind, words?: string) { onSend(kind, words); onClose() }
  return (
    <Sheet title={t.notify.moreTitle} onClose={onClose}>
      <div className="love-grid">
        {KINDS.map((k) => <button key={k} className="love-option" onClick={() => send(k)}>{t.notify.love[k]}</button>)}
      </div>
      <label className="label">{t.notify.customLabel}</label>
      <div className="row love-custom">
        <input className="input" value={text} maxLength={120} placeholder={t.notify.customPlaceholder}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) send('custom', text.trim()) }} />
        <button className="primary-button" disabled={!text.trim()} onClick={() => send('custom', text.trim())}>{t.notify.customSend}</button>
      </div>
      <p className="muted small">{t.notify.customNote}</p>
    </Sheet>
  )
}
