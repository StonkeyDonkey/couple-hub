import { useState } from 'react'
import { useStore } from '../store'
import { nameOf } from '../people'
import { progressPct } from '../reading'
import { isWeekend, readingStreak } from '../streaks'
import { formatDay, todayCairo } from '../dates'
import { t } from '../strings'
import Cover from '../components/Cover'
import type { Shelf } from '../types'
import AddBookSheet from '../components/read/AddBookSheet'
import BookSheet from '../components/read/BookSheet'
import Stars from '../components/Stars'
import { useTimer } from '../components/read/timer'
import Icon from '../components/Icon'
import Streak from '../components/Streak'

export default function Read() {
  const { data, session, names } = useStore()
  const canEdit = session.user === 'her'
  const [shelf, setShelf] = useState<Shelf>('reading')
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [party, setParty] = useState(0)
  const { timer, elapsed } = useTimer()
  const books = Object.values(data.Books).filter((b) => !b.deleted)
  const shown = books.filter((b) => b.shelf === shelf).sort((a, b) =>
    shelf === 'finished' ? (b.finishedAt || '').localeCompare(a.finishedAt || '') : b.updatedAt.localeCompare(a.updatedAt))
  const today = todayCairo()
  const streak = readingStreak(Object.values(data.ReadingSessions), today)
  const streakHint = !canEdit || !isWeekend(today) ? t.streak.readingRest
    : streak.doneToday ? t.streak.readingDone : streak.count ? t.streak.readingTodo : t.streak.readingStart
  const running = timer ? data.Books[timer.bookId] : null

  return (
    <div className="read">
      <h1>{canEdit ? t.read.title : t.read.herTitle(nameOf('her', names))}</h1>
      {!canEdit && <p className="muted small">{t.read.readOnly}</p>}
      <Streak streak={streak} title={t.streak.reading} hint={streakHint} />
      {running && canEdit && (
        <button className="card sort-banner" onClick={() => setOpen(running.id)}>
          <span aria-hidden>⏱️</span><strong className="grow">{t.read.timerRunning(running.title)}</strong><span>{elapsed}</span>
        </button>
      )}

      <div className="seg" role="tablist">
        {(['reading', 'want', 'finished'] as Shelf[]).map((s) => (
          <button key={s} role="tab" aria-selected={shelf === s} className={shelf === s ? 'seg-btn active' : 'seg-btn'} onClick={() => setShelf(s)}>
            {t.read.shelves[s]} <span className="muted tiny">{books.filter((b) => b.shelf === s).length || ''}</span>
          </button>
        ))}
      </div>

      {canEdit && <button className="primary-button wide" onClick={() => setAdding(true)}><Icon name="plus" size={18} />{t.read.addBook}</button>}

      {shown.length === 0 ? <p className="muted center">{t.read.empty[shelf]}</p> : (
        <ul className="book-list">
          {shown.map((b) => {
            const pct = progressPct(b)
            const hearts = Object.values(b.reactions || {}).join('')
            return (
              <li key={b.id}>
                <button className="book-row" onClick={() => setOpen(b.id)}>
                  <Cover url={b.coverUrl} kind="book" />
                  <span className="grow book-main">
                    <strong className="book-title">{b.title}</strong>
                    {b.author && <span className="muted small">{b.author}</span>}
                    {b.shelf === 'reading' && (
                      <>
                        <span className="progress"><span className="progress-fill" style={{ width: `${pct}%` }} /></span>
                        <span className="muted tiny">{t.read.pageOf(b.currentPage, b.totalPages)}{b.totalPages ? ` · ${pct}%` : ''}</span>
                      </>
                    )}
                    {b.shelf === 'finished' && (
                      <span className="muted tiny"><Stars value={b.rating} /> {b.finishedAt ? formatDay(b.finishedAt) : ''}{hearts ? ` · ${hearts}` : ''}{b.comments?.length ? ` · ${t.comments(b.comments.length)}` : ''}</span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {party > 0 && <BurstConfetti key={party} />}
      {adding && <AddBookSheet shelf={shelf} onClose={() => setAdding(false)} onAdded={(id) => { setAdding(false); setOpen(id) }} />}
      {open && <BookSheet bookId={open} onClose={() => setOpen(null)} onFinished={() => { setParty((n) => n + 1); setShelf('finished') }} />}
    </div>
  )
}

/** Confetti when a book is finished. */
function BurstConfetti() {
  const colors = ['#e0457b', '#f7c6d4', '#ffd166', '#9bdeac', '#a0c4ff', '#ffadad']
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 40 }, (_, i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 10) * 120}ms`, animationDuration: `${2200 + (i % 7) * 250}ms` }} />
      ))}
    </div>
  )
}
