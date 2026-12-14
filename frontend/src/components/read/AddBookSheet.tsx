import { useState } from 'react'
import { useStore } from '../../store'
import { newId, type BookHit } from '../../api'
import { todayCairo } from '../../dates'
import { t } from '../../strings'
import type { Shelf } from '../../types'
import Sheet from '../Sheet'
import Icon from '../Icon'

export default function AddBookSheet({ shelf: startShelf, onClose, onAdded }: { shelf: Shelf; onClose: () => void; onAdded: (id: string) => void }) {
  const { api, save } = useStore()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<BookHit[] | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const [shelf, setShelf] = useState<Shelf>(startShelf === 'finished' ? 'want' : startShelf)
  const [manual, setManual] = useState(false)
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [pages, setPages] = useState('')

  async function search() {
    if (q.trim().length < 2) return
    setState('busy')
    try { setHits(await api.searchBooks(q.trim())); setState('idle') } catch { setState('failed') }
  }

  function add(b: { title: string; author: string; coverUrl: string; totalPages: number | null }) {
    const id = newId()
    save('Books', { id, ...b, currentPage: 0, shelf, startedAt: shelf === 'reading' ? todayCairo() : '', finishedAt: '', rating: null, reflection: '' })
    onAdded(id)
  }

  return (
    <Sheet title={t.read.addBook} onClose={onClose}>
      <div className="seg" role="tablist">
        {(['reading', 'want'] as Shelf[]).map((s) => (
          <button key={s} role="tab" aria-selected={shelf === s} className={shelf === s ? 'seg-btn active' : 'seg-btn'} onClick={() => setShelf(s)}>{t.read.shelves[s]}</button>
        ))}
      </div>
      {!manual ? (
        <>
          <form className="row" onSubmit={(e) => { e.preventDefault(); search() }}>
            <input className="input" type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.read.searchPlaceholder} autoFocus />
            <button className="primary-button" disabled={q.trim().length < 2 || state === 'busy'}>{t.read.search}</button>
          </form>
          {state === 'busy' && <p className="muted center">{t.read.searching}</p>}
          {state === 'failed' && <p className="error">{t.read.searchFailed}</p>}
          {hits && hits.length === 0 && state === 'idle' && <p className="muted">{t.read.noResults}</p>}
          <ul className="hit-list">
            {(hits || []).map((h) => (
              <li key={h.key}>
                <button className="hit" onClick={() => add(h)}>
                  {h.coverUrl ? <img className="hit-cover" src={h.coverUrl} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden" }} /> : <span className="hit-cover blank" aria-hidden><Icon name="book" size={20} /></span>}
                  <span className="grow">
                    <strong className="block">{h.title}</strong>
                    <span className="muted small">{[h.author, h.year, h.totalPages ? `${h.totalPages} p.` : ''].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="add-plus" aria-hidden>＋</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="link-button" onClick={() => { setManual(true); setTitle(q) }}>{t.read.byHand}</button>
        </>
      ) : (
        <>
          <label className="label">{t.read.bookTitle}<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus /></label>
          <label className="label">{t.read.author}<input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={200} /></label>
          <label className="label">{t.read.pages}<input className="input" inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, ''))} /></label>
          <button className="primary-button wide" disabled={!title.trim()} onClick={() => add({ title: title.trim(), author: author.trim(), coverUrl: '', totalPages: Number(pages) || null })}>{t.save}</button>
        </>
      )}
    </Sheet>
  )
}
