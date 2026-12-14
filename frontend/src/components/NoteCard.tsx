import type { Note } from '../types'
import { useStore } from '../store'
import { usePhoto } from '../photos'
import { formatDay, timeAgo } from '../dates'
import { nameOf } from '../people'
import { t } from '../strings'
import Icon from './Icon'

const PASTELS = ['#ffe3ec', '#fff1d6', '#e5f6ea', '#e6efff', '#f3e8ff', '#ffe9df']

function pastel(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0
  return PASTELS[Math.abs(h) % PASTELS.length]
}

export function Photo({ photoId, alt }: { photoId: string; alt: string }) {
  const src = usePhoto(photoId)
  return src ? <img className="note-photo" src={src} alt={alt} /> : <div className="note-photo placeholder" aria-label={alt} />
}

export default function NoteCard({ note, compact, onOpen }: { note: Note; compact?: boolean; onOpen?: () => void }) {
  const { session, names } = useStore()
  const author = note.author === session.user ? t.us.you : nameOf(note.author, names)
  const reactions = Object.values(note.reactions || {})
  return (
    <article className={compact ? 'note-card compact' : 'note-card'} style={{ background: pastel(note.id) }} onClick={onOpen}>
      {note.pinned && <div className="pin-badge"><Icon name="pin" size={14} />{t.us.pinned}</div>}
      {note.type === 'memory' && note.photoId && <Photo photoId={note.photoId} alt={note.text || t.us.newMemory} />}
      {note.sticker && <div className="sticker" aria-hidden>{note.sticker}</div>}
      {note.text && <p className="note-text">{note.text}</p>}
      <footer className="note-meta">
        <span>{author} · {note.type === 'memory' && note.memoryDate ? formatDay(note.memoryDate) : timeAgo(note.createdAt)}</span>
        <span className="note-counts">
          {reactions.length > 0 && <span>{reactions.join('')}</span>}
          {note.replies?.length > 0 && <span className="with-icon"><Icon name="chat" size={14} />{note.replies.length}</span>}
        </span>
      </footer>
    </article>
  )
}
