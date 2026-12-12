import { useState } from 'react'
import { useStore } from '../store'
import { t } from '../strings'
import NoteCard from '../components/NoteCard'
import NoteDetail from '../components/NoteDetail'
import Composer from '../components/Composer'

export default function Us() {
  const { data, loaded } = useStore()
  const [open, setOpen] = useState<string | null>(null)
  const [composing, setComposing] = useState<'note' | 'memory' | null>(null)

  // Pinned memories first, then newest first.
  const notes = Object.values(data.Notes).sort((a, b) =>
    Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))

  return (
    <div className="us">
      <div className="screen-head">
        <h1>{t.us.title}</h1>
        <div className="row">
          <button className="primary-button" onClick={() => setComposing('note')}>💌 {t.us.newNote}</button>
          <button className="primary-button" onClick={() => setComposing('memory')}>📸 {t.us.newMemory}</button>
        </div>
      </div>
      {notes.length === 0
        ? <p className="muted center">{loaded ? t.us.empty : t.loading}</p>
        : <div className="wall">{notes.map((n) => <NoteCard key={n.id} note={n} onOpen={() => setOpen(n.id)} />)}</div>}
      {open && <NoteDetail noteId={open} onClose={() => setOpen(null)} />}
      {composing && <Composer type={composing} onClose={() => setComposing(null)} />}
    </div>
  )
}
