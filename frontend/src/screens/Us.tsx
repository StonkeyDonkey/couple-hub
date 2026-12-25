import { useState } from 'react'
import type { Note } from '../types'
import { nameOf, partnerOf } from '../people'
import { useStore } from '../store'
import { t } from '../strings'
import NoteCard from '../components/NoteCard'
import NoteDetail from '../components/NoteDetail'
import Composer from '../components/Composer'
import Countdowns from '../components/us/Countdowns'
import Letters from '../components/us/Letters'
import Icon from '../components/Icon'
import Streak, { sharedStreakHint } from '../components/Streak'
import { noteStreak } from '../streaks'
import { todayCairo } from '../dates'

const BOARD_DAYS = 2

/** Notes newest first, grouped under "December 2026"-style headings (Cairo time). */
function byMonth(notes: Note[]): [string, Note[]][] {
  const fmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' })
  const groups = new Map<string, Note[]>()
  for (const n of [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const label = fmt.format(new Date(n.createdAt))
    groups.set(label, [...(groups.get(label) || []), n])
  }
  return [...groups.entries()]
}

export type UsSection = 'board' | 'dates' | 'letters'

export default function Us({ section, onSection }: { section: UsSection; onSection: (s: UsSection) => void }) {
  const { data, loaded, names, session } = useStore()
  const [open, setOpen] = useState<string | null>(null)
  const [composing, setComposing] = useState<'note' | 'memory' | null>(null)
  const [history, setHistory] = useState(false)

  // Pinned first, then newest first.
  const all = Object.values(data.Notes).filter((n) => !n.deleted).sort((a, b) =>
    Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
  // The board keeps only the last 2 days (and anything pinned); everything stays in History.
  // Compare as times, not text: dates are saved with a +02:00 offset or as UTC.
  const cutoff = Date.now() - BOARD_DAYS * 86400000
  const board = all.filter((n) => n.pinned || Date.parse(n.createdAt) >= cutoff)
  const sent = (u: 'faris' | 'her') => all.filter((n) => n.author === u).length // written and photo notes
  const months = byMonth(all)
  const streak = noteStreak(all, todayCairo())

  return (
    <div className="us">
      <div className="screen-head">
        <h1>{t.us.title}</h1>
        {section === 'board' && (
          <div className="row">
            <button className="primary-button" onClick={() => setComposing('note')}><Icon name="pen" size={18} />{t.us.newNote}</button>
            <button className="primary-button" onClick={() => setComposing('memory')}><Icon name="camera" size={18} />{t.us.newMemory}</button>
          </div>
        )}
      </div>
      <div className="seg" role="tablist">
        {(['board', 'dates', 'letters'] as UsSection[]).map((s) => (
          <button key={s} role="tab" aria-selected={section === s} className={section === s ? 'seg-btn active' : 'seg-btn'} onClick={() => { onSection(s); setHistory(false) }}>{t.sections[s]}</button>
        ))}
      </div>
      {section === 'dates' && <Countdowns />}
      {section === 'letters' && <Letters />}
      {section === 'board' && !history && (all.length === 0
        ? <p className="muted center">{loaded ? t.us.empty : t.loading}</p>
        : <>
          <Streak streak={streak} title={t.streak.notes.title} hint={sharedStreakHint(streak, session.user, nameOf(partnerOf(session.user), names))} />
          <p className="note-counts-line">{t.us.countsLabel}: {t.us.sentCount(nameOf('faris', names), sent('faris'))} · {t.us.sentCount(nameOf('her', names), sent('her'))}</p>
          {board.length === 0
            ? <p className="muted center">{t.us.quiet}</p>
            : <div className="wall">{board.map((n) => <NoteCard key={n.id} note={n} onOpen={() => setOpen(n.id)} />)}</div>}
          <p className="muted small center">{t.us.boardHint}</p>
          <button className="secondary-button wide" onClick={() => { setHistory(true); window.scrollTo(0, 0) }}>{t.us.history(all.length)}</button>
        </>)}
      {section === 'board' && history && <>
        <button className="secondary-button wide" onClick={() => setHistory(false)}>{t.us.backToBoard}</button>
        <h2>{t.us.historyTitle}</h2>
        {months.map(([label, notes]) => (
          <section key={label}>
            <h3 className="month-head">{label}</h3>
            <div className="wall">{notes.map((n) => <NoteCard key={n.id} note={n} onOpen={() => setOpen(n.id)} />)}</div>
          </section>
        ))}
      </>}
      {open && <NoteDetail noteId={open} onClose={() => setOpen(null)} />}
      {composing && <Composer type={composing} onClose={() => setComposing(null)} />}
    </div>
  )
}
