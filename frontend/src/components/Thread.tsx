import { useState } from 'react'
import { useStore } from '../store'
import { nameOf } from '../people'
import { timeAgo } from '../dates'
import { t } from '../strings'
import type { Comment, Reactions } from '../types'

type Commentable = 'Transactions' | 'Books' | 'Reflections'

/** Reactions summary + comments + a box to add one. Used on transactions, finished books and reflections. */
export default function Thread({ table, row }: { table: Commentable; row: { id: string; reactions: Reactions; comments: Comment[] } }) {
  const { session, names, comment } = useStore()
  const [text, setText] = useState('')
  const send = () => { if (text.trim()) { comment(table, row.id, text); setText('') } }
  const hearts = Object.entries(row.reactions || {})
  return (
    <div className="tx-thread">
      <div className="label">{t.money.comments}{hearts.length > 0 && <span> · {hearts.map(([u, e]) => `${e} ${nameOf(u as 'her' | 'faris', names)}`).join(', ')}</span>}</div>
      <div className="thread">
        {(row.comments || []).map((c) => (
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

/** ❤️ button with a little burst; both people can use it. */
export function HeartButton({ table, row }: { table: Commentable; row: { id: string; reactions: Reactions } }) {
  const { session, react } = useStore()
  const loved = row.reactions?.[session.user] === '❤️'
  return (
    <button className={loved ? 'reaction picked' : 'reaction'} onClick={() => react(table, row.id, '❤️')} aria-pressed={loved} aria-label="❤️">❤️</button>
  )
}
