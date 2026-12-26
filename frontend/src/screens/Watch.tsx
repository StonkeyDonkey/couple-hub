import { useState } from 'react'
import { useStore } from '../store'
import { nameOf } from '../people'
import { liveEpisodes, nextEpisode, statusesFor } from '../reading'
import { todayCairo } from '../dates'
import { t } from '../strings'
import Cover from '../components/Cover'
import Stars from '../components/Stars'
import type { ShowStatus } from '../types'
import AddShowSheet from '../components/watch/AddShowSheet'
import ShowSheet, { tickEpisode } from '../components/watch/ShowSheet'
import Icon from '../components/Icon'

export default function Watch() {
  const { data, session, names, save } = useStore()
  const canEdit = session.user === 'her'
  const [movies, setMovies] = useState(false)
  const [status, setStatus] = useState<ShowStatus>('watching')
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const shows = Object.values(data.Shows).filter((s) => !s.deleted && (s.kind === 'movie') === movies)
  const shown = shows.filter((s) => s.status === status).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const allEps = Object.values(data.Episodes)
  const today = todayCairo()
  const pick = (m: boolean) => { setMovies(m); setStatus(statusesFor(m)[0]) }

  return (
    <div className="watch">
      <h1>{canEdit ? t.watch.title : t.watch.herTitle(nameOf('her', names))}</h1>
      {!canEdit && <p className="muted small">{t.watch.readOnly}</p>}
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={!movies} className={movies ? 'seg-btn' : 'seg-btn active'} onClick={() => pick(false)}><Icon name="tv" size={16} />{t.watch.kinds.series}</button>
        <button role="tab" aria-selected={movies} className={movies ? 'seg-btn active' : 'seg-btn'} onClick={() => pick(true)}><Icon name="film" size={16} />{t.watch.kinds.movie}</button>
      </div>
      <div className="seg" role="tablist">
        {statusesFor(movies).map((s) => (
          <button key={s} role="tab" aria-selected={status === s} className={status === s ? 'seg-btn active' : 'seg-btn'} onClick={() => setStatus(s)}>{(movies ? t.watch.movieStatuses : t.watch.statuses)[s]}</button>
        ))}
      </div>
      {canEdit && <button className="primary-button wide" onClick={() => setAdding(true)}><Icon name="plus" size={18} />{movies ? t.watch.addMovie : t.watch.addShow}</button>}
      {shown.length === 0 ? <p className="muted center">{movies ? t.watch.emptyMovies : t.watch.empty}</p> : (
        <ul className="book-list">
          {shown.map((s) => {
            const eps = liveEpisodes(allEps, s.id)
            const watched = eps.filter((e) => e.watchedAt).length
            const next = nextEpisode(eps, today)
            return (
              <li key={s.id} className={canEdit && next && s.status === 'watching' ? 'show-item has-next' : 'show-item'}>
                <button className="book-row" onClick={() => setOpen(s.id)}>
                  <Cover url={s.posterUrl} kind={movies ? 'film' : 'tv'} />
                  <span className="grow book-main">
                    <strong className="book-title">{s.title}</strong>
                    {movies && s.rating && <Stars value={s.rating} />}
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
      {adding && <AddShowSheet movie={movies} onClose={() => setAdding(false)} onAdded={(id) => { setAdding(false); setStatus(data.Shows[id]?.status ?? statusesFor(movies)[0]); setOpen(id) }} />}
      {open && <ShowSheet showId={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
