import { useState, type MouseEvent } from 'react'
import { useStore } from '../store'
import { REACTIONS } from '../types'
import { timeAgo } from '../dates'
import { nameOf } from '../people'
import { t } from '../strings'
import Sheet from './Sheet'
import NoteCard from './NoteCard'
import { useBurst } from './Burst'

export default function NoteDetail({ noteId, onClose }: { noteId: string; onClose: () => void }) {
  const { data, session, names, react, comment, save, remove } = useStore()
  const note = data.Notes[noteId]
  const [reply, setReply] = useState('')
  const { fire, layer } = useBurst()
  if (!note) return null
  const mine = note.author === session.user
  const myReaction = note.reactions?.[session.user]

  function tapReaction(e: MouseEvent, emoji: string) {
    if (myReaction !== emoji) fire(e.clientX, e.clientY, emoji)
    react('Notes', note.id, emoji)
  }

  function send() {
    if (!reply.trim()) return
    comment('Notes', note.id, reply)
    setReply('')
  }

  return (
    <Sheet onClose={onClose}>
      {layer}
      <NoteCard note={note} />
      <div className="reaction-bar">
        {REACTIONS.map((r) => (
          <button key={r} className={myReaction === r ? 'reaction picked' : 'reaction'} onClick={(e) => tapReaction(e, r)}>{r}</button>
        ))}
      </div>

      <div className="thread">
        {(note.replies || []).map((c) => (
          <div key={c.id} className={c.user === session.user ? 'bubble mine' : 'bubble'}>
            <div>{c.text}</div>
            <div className="bubble-meta">{c.user === session.user ? t.us.you : nameOf(c.user, names)} · {timeAgo(c.at)}</div>
          </div>
        ))}
      </div>
      <div className="row">
        <input className="input" value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t.us.reply}
          maxLength={1000} onKeyDown={(e) => e.key === 'Enter' && send()} />
        <button className="primary-button" onClick={send} disabled={!reply.trim()}>{t.us.send}</button>
      </div>

      <div className="row actions">
        {note.type === 'memory' && (
          <button className="secondary-button" onClick={() => save('Notes', { id: note.id, pinned: !note.pinned })}>
            📌 {note.pinned ? t.us.unpin : t.us.pin}
          </button>
        )}
        {mine && (
          <button className="danger-button" onClick={() => { if (confirm(t.us.deleteConfirm)) { remove('Notes', note.id); onClose() } }}>
            {t.delete}
          </button>
        )}
      </div>
    </Sheet>
  )
}
