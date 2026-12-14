import { useState } from 'react'
import { useStore } from '../store'
import { nameOf } from '../people'
import { liveEpisodes, nextEpisode } from '../reading'
import { todayCairo } from '../dates'
import { t } from '../strings'
import Cover from '../components/Cover'
import type { ShowStatus } from '../types'
import AddShowSheet from '../components/watch/AddShowSheet'
import ShowSheet, { tickEpisode } from '../components/watch/ShowSheet'
import Icon from '../components/Icon'

export default function Watch() {
  const { data, session, names, save } = useStore()
  const canEdit = session.user === 'her'
  const [status, setStatus] = useState<ShowStatus>('watching')
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const shows = Object.values(data.Shows).filter((s) => !s.deleted)
  const shown = shows.filter((s) => s.status === status).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const allEps = Object.values(data.Episodes)
  const today = todayCairo()

  return (
    <div className="watch">
      <h1>{canEdit ? t.watch.title : t.watch.herTitle(nameOf('her', names))}</h1>
      {!canEdit && <p className="muted small">{t.watch.readOnly}</p>}
      <div className="seg" role="tablist">
        {(['watching', 'paused', 'finished', 'dropped'] as ShowStatus[]).map((s) => (
          <button key={s} role="tab" aria-selected={status === s} className={status === s ? 'seg-btn active' : 'seg-btn'} onClick={() => setStatus(s)}>{t.watch.statuses[s]}</button>
        ))}
      </div>
      {canEdit && <button className="primary-button wide" onClick={() => setAdding(true)}><Icon name="plus" size={18} />{t.watch.addShow}</button>}
      {shown.length === 0 ? <p className="muted center">{t.watch.empty}</p> : (
        <ul className="book-list">
          {shown.map((s) => {
            const eps = liveEpisodes(allEps, s.id)
            const watched = eps.filter((e) => e.watchedAt).length
            const next = nextEpisode(eps, today)
            return (
              <li key={s.id} className={canEdit && next && s.status === 'watching' ? 'show-item has-next' : 'show-item'}>
                <button className="book-row" onClick={() => setOpen(s.id)}>
                  <Cover url={s.posterUrl} kind="tv" />
                  <span className="grow book-main">
                    <strong className="book-title">{s.title}</strong>
                    {eps.length > 0 && (
                      <>
                        <span className="progress"><span className="progress-fill" style={{ width: `${Math.round((watched / eps.length) * 100)}%` }} /></span>
                        <span className="muted tiny">{watched}/{eps.length}{next ? ` · ${t.watch.next(next.season, next.number)}` : ` · ${t.watch.allWatched}`}</span>
                      </>
                    )}
                  </span>
                </button>
                {canEdit && next && s.status === 'watching' && (
                  <button className="next-ep" onClick={() => tickEpisode(save, next, true)} aria-label={t.watch.nextButton}>✓ {t.watch.episodeLabel(next.season, next.number)}</button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {adding && <AddShowSheet onClose={() => setAdding(false)} onAdded={(id) => { setAdding(false); setStatus('watching'); setOpen(id) }} />}
      {open && <ShowSheet showId={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
