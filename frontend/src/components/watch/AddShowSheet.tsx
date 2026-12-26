import { useState } from 'react'
import { useStore } from '../../store'
import { newId, type MovieHit, type ShowHit } from '../../api'
import { statusesFor } from '../../reading'
import { t } from '../../strings'
import Sheet from '../Sheet'
import Icon from '../Icon'

export default function AddShowSheet({ movie, onClose, onAdded }: { movie: boolean; onClose: () => void; onAdded: (showId: string) => void }) {
  const { api, data, save, syncNow, showToast } = useStore()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<(ShowHit | MovieHit)[] | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'adding'>('idle')
  const [manual, setManual] = useState(false)
  const [title, setTitle] = useState('')
  const live = Object.values(data.Shows).filter((s) => !s.deleted)
  // Different movies can share a title, so the poster has to match too.
  const mine = (h: ShowHit | MovieHit) => live.find((s) => 'about' in h ? s.kind === 'movie' && s.title === h.title && s.posterUrl === h.posterUrl : s.tvmazeId === h.tvmazeId)?.id

  async function search() {
    if (q.trim().length < 2) return
    setState('busy')
    try { setHits(await (movie ? api.searchMovies(q.trim()) : api.searchShows(q.trim()))); setState('idle') } catch { setState('failed') }
  }

  function saveNew(title: string, posterUrl: string) {
    const id = newId()
    save('Shows', { id, kind: movie ? 'movie' : '', tvmazeId: null, title, posterUrl, status: statusesFor(movie)[0], rating: null })
    onAdded(id)
  }

  async function add(h: ShowHit | MovieHit) {
    const have = mine(h)
    if (have) { showToast(t.watch.already); onAdded(have); return }
    if ('about' in h) { saveNew(h.title, h.posterUrl); return }
    setState('adding')
    try {
      const r = await api.importShow(h.tvmazeId)
      await syncNow()
      showToast(t.watch.added(r.added))
      onAdded(r.showId)
    } catch {
      setState('failed')
    }
  }

  return (
    <Sheet title={movie ? t.watch.addMovie : t.watch.addShow} onClose={onClose}>
      {!manual ? (
        <>
          <form className="row" onSubmit={(e) => { e.preventDefault(); search() }}>
            <input className="input" type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={movie ? t.watch.movieTitle : t.watch.searchPlaceholder} autoFocus />
            <button className="primary-button" disabled={q.trim().length < 2 || state === 'busy' || state === 'adding'}>{t.read.search}</button>
          </form>
          {state === 'busy' && <p className="muted center">{t.read.searching}</p>}
          {state === 'adding' && <p className="muted center">{t.watch.adding}</p>}
          {state === 'failed' && <p className="error">{t.read.searchFailed}</p>}
          {hits && hits.length === 0 && state === 'idle' && <p className="muted">{t.read.noResults}</p>}
          <ul className="hit-list">
            {(hits || []).map((h) => (
              <li key={'about' in h ? h.title + h.about + h.posterUrl : h.tvmazeId}>
                <button className="hit" onClick={() => add(h)} disabled={state === 'adding'}>
                  {h.posterUrl ? <img className="hit-cover" src={h.posterUrl} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden" }} /> : <span className="hit-cover blank" aria-hidden><Icon name={movie ? 'film' : 'tv'} size={20} /></span>}
                  <span className="grow">
                    <strong className="block">{h.title}</strong>
                    <span className="muted small">{'about' in h ? h.about : [h.year, h.network].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="add-plus" aria-hidden>{mine(h) ? '✓' : '＋'}</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="link-button" onClick={() => { setManual(true); setTitle(q) }}>{movie ? t.watch.movieByHand : t.watch.byHand}</button>
        </>
      ) : (
        <>
          <label className="label">{movie ? t.watch.movieTitle : t.watch.showTitle}<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus /></label>
          <button className="primary-button wide" disabled={!title.trim()} onClick={() => saveNew(title.trim(), '')}>{t.save}</button>
        </>
      )}
    </Sheet>
  )
}
