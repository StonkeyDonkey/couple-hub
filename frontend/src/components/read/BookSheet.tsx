import { useState } from 'react'
import { useStore } from '../../store'
import { newId } from '../../api'
import { formatDay, todayCairo } from '../../dates'
import { afterSession, bookStats, progressPct } from '../../reading'
import { t } from '../../strings'
import type { Book, BookNote, Shelf } from '../../types'
import Sheet from '../Sheet'
import Cover from '../Cover'
import Stars from '../Stars'
import Thread, { HeartButton } from '../Thread'
import { startTimer, stopTimer, useTimer } from './timer'
import Icon from '../Icon'

type Mode = { kind: 'view' } | { kind: 'log'; minutes: number } | { kind: 'finish' }

export default function BookSheet({ bookId, onClose, onFinished }: { bookId: string; onClose: () => void; onFinished: () => void }) {
  const { data, session } = useStore()
  const [mode, setMode] = useState<Mode>({ kind: 'view' })
  const book = data.Books[bookId]
  if (!book || book.deleted) return null
  if (mode.kind === 'log') return <LogSheet book={book} minutes={mode.minutes} onDone={(reachedEnd) => setMode(reachedEnd ? { kind: 'finish' } : { kind: 'view' })} />
  if (mode.kind === 'finish') return <FinishSheet book={book} onDone={(done) => { setMode({ kind: 'view' }); if (done) onFinished() }} />
  return <BookView book={book} canEdit={session.user === 'her'} onClose={onClose} onLog={(m) => setMode({ kind: 'log', minutes: m })} onFinish={() => setMode({ kind: 'finish' })} />
}

function BookView({ book, canEdit, onClose, onLog, onFinish }: { book: Book; canEdit: boolean; onClose: () => void; onLog: (minutes: number) => void; onFinish: () => void }) {
  const { data, save, remove } = useStore()
  const { timer, elapsed } = useTimer()
  const sessions = Object.values(data.ReadingSessions)
  const st = bookStats(book, sessions, todayCairo())
  const pct = progressPct(book)
  const running = timer?.bookId === book.id
  const mySessions = sessions.filter((s) => !s.deleted && s.bookId === book.id).sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))

  return (
    <Sheet title={book.title} onClose={onClose}>
      <div className="book-head">
        <Cover url={book.coverUrl} kind="book" big />
        <div className="grow">
          {book.author && <div className="strong">{book.author}</div>}
          <div className="muted small">{t.read.shelves[book.shelf]}{book.startedAt ? ` · ${t.read.startedOn(formatDay(book.startedAt))}` : ''}</div>
          {book.finishedAt && <div className="muted small">{t.read.finishedOn(formatDay(book.finishedAt))}</div>}
          {book.shelf === 'finished' && <Stars value={book.rating} />}
          <div className="progress"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
          <div className="muted small">{t.read.pageOf(book.currentPage, book.totalPages)}{book.totalPages ? ` · ${pct}%` : ''}</div>
        </div>
      </div>

      {canEdit && book.shelf !== 'finished' && (
        <div className="row">
          {running
            ? <button className="primary-button grow" onClick={() => onLog(stopTimer())}>{t.read.stopTimer(elapsed)}</button>
            : <button className="primary-button grow" onClick={() => startTimer(book.id)}>{t.read.startTimer}</button>}
          <button className="secondary-button" onClick={() => onLog(0)}>{t.read.logSession}</button>
        </div>
      )}

      {st.sessions > 0 && (
        <div className="stat-grid">
          <div className="stat"><span className="muted tiny">{t.read.stats.time}</span><strong>{t.read.minutes(st.minutes)}</strong></div>
          <div className="stat"><span className="muted tiny">{t.read.stats.pace}</span><strong>{st.pagesPerDay ?? '—'}</strong></div>
          <div className="stat"><span className="muted tiny">{t.read.stats.avg}</span><strong>{st.avgMinutes ? t.read.minutes(st.avgMinutes) : '—'}</strong></div>
          <div className="stat"><span className="muted tiny">{t.read.stats.sessions}</span><strong>{st.sessions}</strong></div>
        </div>
      )}

      {book.shelf === 'finished' && (
        <section className="reflection-box">
          {book.reflection && <p className="reflection-text">{book.reflection}</p>}
          <div className="center"><HeartButton table="Books" row={book} /></div>
          <Thread table="Books" row={book} />
        </section>
      )}

      <Notes book={book} canEdit={canEdit} />

      {mySessions.length > 0 && (
        <>
          <h3 className="label">{t.read.sessionsTitle}</h3>
          <ul className="plain-list">
            {mySessions.slice(0, 20).map((s) => (
              <li key={s.id} className="list-line">
                <span className="grow small">{formatDay(s.date)} · {[s.minutes ? t.read.minutes(s.minutes) : '', s.toPage !== null ? `p. ${s.fromPage ?? '?'}–${s.toPage}` : ''].filter(Boolean).join(' · ')}</span>
                {canEdit && <button className="icon-button" aria-label={t.delete} onClick={() => remove('ReadingSessions', s.id)}><Icon name="trash" /></button>}
              </li>
            ))}
          </ul>
        </>
      )}

      {canEdit && (
        <>
          <div className="label">{t.read.moveTo}</div>
          <div className="money-actions">
            {(['reading', 'want'] as Shelf[]).filter((s) => s !== book.shelf).map((s) => (
              <button key={s} className="secondary-button" onClick={() => save('Books', { id: book.id, shelf: s, ...(s === 'reading' && !book.startedAt ? { startedAt: todayCairo() } : {}), finishedAt: '' })}>{t.read.shelves[s]}</button>
            ))}
            {book.shelf !== 'finished' && <button className="primary-button" onClick={onFinish}>{t.read.finish}</button>}
            {book.shelf === 'finished' && <button className="secondary-button" onClick={onFinish}><Icon name="pen" size={16} />{t.read.reflection}</button>}
          </div>
          <div className="center">
            <button className="danger-button" onClick={() => { if (confirm(t.read.deleteBook)) { remove('Books', book.id); onClose() } }}>{t.delete}</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

function Notes({ book, canEdit }: { book: Book; canEdit: boolean }) {
  const { data, save, remove } = useStore()
  const [kind, setKind] = useState<BookNote['kind']>('quote')
  const [text, setText] = useState('')
  const [page, setPage] = useState('')
  const notes = Object.values(data.BookNotes).filter((n) => !n.deleted && n.bookId === book.id).sort((a, b) => (a.page ?? 1e9) - (b.page ?? 1e9) || a.createdAt.localeCompare(b.createdAt))
  const add = () => {
    if (!text.trim()) return
    save('BookNotes', { id: newId(), bookId: book.id, kind, text: text.trim(), page: page ? Number(page) : null })
    setText(''); setPage('')
  }
  return (
    <section>
      <h3 className="label">{t.read.notes}</h3>
      {notes.length === 0 && <p className="muted small">{t.read.noNotes}</p>}
      {notes.map((n) => (
        <div key={n.id} className={n.kind === 'quote' ? 'book-note quote' : 'book-note'}>
          <p dir="auto">{n.text}</p>
          <div className="row tight">
            <span className="muted tiny grow">{n.page !== null ? `${t.read.page} ${n.page}` : ''}</span>
            {canEdit && <button className="icon-button" aria-label={t.delete} onClick={() => confirm(t.read.deleteNote) && remove('BookNotes', n.id)}><Icon name="trash" /></button>}
          </div>
        </div>
      ))}
      {canEdit && (
        <div className="note-add">
          <div className="seg">
            {(['quote', 'note'] as const).map((k) => <button key={k} className={kind === k ? 'seg-btn active' : 'seg-btn'} onClick={() => setKind(k)}>{t.read[k]}</button>)}
          </div>
          <textarea className="input textarea" dir="auto" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.read.noteText} maxLength={3000} />
          <div className="row tight">
            <input className="input page-input" inputMode="numeric" placeholder={t.read.page} value={page} onChange={(e) => setPage(e.target.value.replace(/\D/g, ''))} />
            <button className="primary-button grow" onClick={add} disabled={!text.trim()}>{t.read.addNote}</button>
          </div>
        </div>
      )}
    </section>
  )
}

function LogSheet({ book, minutes: start, onDone }: { book: Book; minutes: number; onDone: (reachedEnd: boolean) => void }) {
  const { save } = useStore()
  const [minutes, setMinutes] = useState(start ? String(start) : '')
  const [fromPage, setFromPage] = useState(String(book.currentPage || 0))
  const [toPage, setToPage] = useState('')
  const [error, setError] = useState('')
  const num = (s: string) => (s.trim() === '' ? null : Number(s))

  function submit() {
    const m = num(minutes) || 0, from = num(fromPage), to = num(toPage)
    if (!m && to === null) { setError(t.read.needLog); return }
    if (from !== null && to !== null && to < from) { setError(t.read.needLog); return }
    const today = todayCairo()
    save('ReadingSessions', { id: newId(), bookId: book.id, date: today, minutes: m, fromPage: to === null ? null : from, toPage: to, note: '' })
    const patch = afterSession(book, to, today)
    if (patch) save('Books', { id: book.id, ...patch })
    onDone(!!book.totalPages && to !== null && to >= book.totalPages)
  }

  return (
    <Sheet title={t.read.logTitle} onClose={() => onDone(false)}>
      <div className="muted small">{book.title}</div>
      <label className="label">{t.read.minutesLabel}<input className="input" inputMode="numeric" value={minutes} onChange={(e) => { setMinutes(e.target.value.replace(/\D/g, '')); setError('') }} autoFocus={!start} /></label>
      <div className="row tight">
        <label className="label grow">{t.read.fromPage}<input className="input" inputMode="numeric" value={fromPage} onChange={(e) => setFromPage(e.target.value.replace(/\D/g, ''))} /></label>
        <label className="label grow">{t.read.toPage}<input className="input" inputMode="numeric" value={toPage} onChange={(e) => { setToPage(e.target.value.replace(/\D/g, '')); setError('') }} autoFocus={!!start} /></label>
      </div>
      <p className="error" role="alert">{error}</p>
      <button className="primary-button wide" onClick={submit}>{t.save}</button>
    </Sheet>
  )
}

function FinishSheet({ book, onDone }: { book: Book; onDone: (finished: boolean) => void }) {
  const { save } = useStore()
  const [rating, setRating] = useState<number | null>(book.rating)
  const [date, setDate] = useState(book.finishedAt || todayCairo())
  const [reflection, setReflection] = useState(book.reflection)
  const firstTime = book.shelf !== 'finished'
  function submit() {
    save('Books', { id: book.id, shelf: 'finished', finishedAt: date, rating, reflection: reflection.trim(),
      ...(book.totalPages ? { currentPage: book.totalPages } : {}), ...(!book.startedAt ? { startedAt: date } : {}) })
    onDone(firstTime)
  }
  return (
    <Sheet title={t.read.finishTitle} onClose={() => onDone(false)}>
      <div className="strong">{book.title}</div>
      <div className="label">{t.read.rating}</div>
      <Stars value={rating} onChange={setRating} />
      <label className="label">{t.money.date}<input className="input" type="date" value={date} max={todayCairo()} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="label">{t.read.reflection}
        <textarea className="input textarea" dir="auto" rows={5} value={reflection} onChange={(e) => setReflection(e.target.value)} placeholder={t.read.reflectionHint} maxLength={5000} />
      </label>
      <button className="primary-button wide" onClick={submit}>{t.save}</button>
    </Sheet>
  )
}
