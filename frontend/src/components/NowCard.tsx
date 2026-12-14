import { useStore } from '../store'
import { liveEpisodes, nextEpisode, progressPct } from '../reading'
import { todayCairo } from '../dates'
import { t } from '../strings'
import { tickEpisode } from './watch/ShowSheet'
import Icon from './Icon'

/** Home: the book she's reading and the show she's watching (newest first), with "Next episode". */
export default function NowCard({ onOpenRead, onOpenWatch }: { onOpenRead: () => void; onOpenWatch: () => void }) {
  const { data, session, save } = useStore()
  const book = Object.values(data.Books).filter((b) => !b.deleted && b.shelf === 'reading').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  const show = Object.values(data.Shows).filter((s) => !s.deleted && s.status === 'watching').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  if (!book && !show) return null
  const eps = show ? liveEpisodes(Object.values(data.Episodes), show.id) : []
  const next = show ? nextEpisode(eps, todayCairo()) : null
  const pct = book ? progressPct(book) : 0
  return (
    <section className="now-cards">
      {book && (
        <button className="card now-card" onClick={onOpenRead}>
          <span className="muted tiny with-icon"><Icon name="book" size={14} />{t.read.homeCard}</span>
          <strong className="now-title">{book.title}</strong>
          <span className="progress"><span className="progress-fill" style={{ width: `${pct}%` }} /></span>
          <span className="muted tiny">{t.read.pageOf(book.currentPage, book.totalPages)}{book.totalPages ? ` · ${pct}%` : ''}</span>
        </button>
      )}
      {show && (
        <div className="card now-card">
          <button className="now-open" onClick={onOpenWatch}>
            <span className="muted tiny with-icon"><Icon name="tv" size={14} />{t.watch.homeCard}</span>
            <strong className="now-title">{show.title}</strong>
            <span className="muted tiny">{next ? t.watch.next(next.season, next.number) : eps.length ? t.watch.allWatched : ''}</span>
          </button>
          {session.user === 'her' && next && (
            <button className="next-ep" onClick={() => tickEpisode(save, next, true)}><Icon name="check" size={18} />{t.watch.episodeLabel(next.season, next.number)}</button>
          )}
        </div>
      )}
    </section>
  )
}
