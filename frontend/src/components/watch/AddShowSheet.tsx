import { useState } from 'react'
import { useStore } from '../../store'
import { newId, type ShowHit } from '../../api'
import { t } from '../../strings'
import Sheet from '../Sheet'
import Icon from '../Icon'

export default function AddShowSheet({ onClose, onAdded }: { onClose: () => void; onAdded: (showId: string) => void }) {
  const { api, data, save, syncNow, showToast } = useStore()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<ShowHit[] | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'adding'>('idle')
  const [manual, setManual] = useState(false)
  const [title, setTitle] = useState('')
  const mine = new Map(Object.values(data.Shows).filter((s) => !s.deleted && s.tvmazeId).map((s) => [s.tvmazeId, s.id]))

  async function search() {
    if (q.trim().length < 2) return
    setState('busy')
    try { setHits(await api.searchShows(q.trim())); setState('idle') } catch { setState('failed') }
  }

  async function add(h: ShowHit) {
    const have = mine.get(h.tvmazeId)
    if (have) { showToast(t.watch.already); onAdded(have); return }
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
    <Sheet title={t.watch.addShow} onClose={onClose}>
      {!manual ? (
        <>
          <form className="row" onSubmit={(e) => { e.preventDefault(); search() }}>
            <input className="input" type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.watch.searchPlaceholder} autoFocus />
            <button className="primary-button" disabled={q.trim().length < 2 || state === 'busy' || state === 'adding'}>{t.read.search}</button>
          </form>
          {state === 'busy' && <p className="muted center">{t.read.searching}</p>}
          {state === 'adding' && <p className="muted center">{t.watch.adding}</p>}
          {state === 'failed' && <p className="error">{t.read.searchFailed}</p>}
          {hits && hits.length === 0 && state === 'idle' && <p className="muted">{t.read.noResults}</p>}
          <ul className="hit-list">
            {(hits || []).map((h) => (
              <li key={h.tvmazeId}>
                <button className="hit" onClick={() => add(h)} disabled={state === 'adding'}>
                  {h.posterUrl ? <img className="hit-cover" src={h.posterUrl} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden" }} /> : <span className="hit-cover blank" aria-hidden><Icon name="tv" size={20} /></span>}
                  <span className="grow">
                    <strong className="block">{h.title}</strong>
                    <span className="muted small">{[h.year, h.network].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="add-plus" aria-hidden>{mine.has(h.tvmazeId) ? '✓' : '＋'}</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="link-button" onClick={() => { setManual(true); setTitle(q) }}>{t.watch.byHand}</button>
        </>
      ) : (
        <>
          <label className="label">{t.watch.showTitle}<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus /></label>
          <button className="primary-button wide" disabled={!title.trim()} onClick={() => {
            const id = newId()
            save('Shows', { id, tvmazeId: null, title: title.trim(), posterUrl: '', status: 'watching', rating: null })
            onAdded(id)
          }}>{t.save}</button>
        </>
      )}
    </Sheet>
  )
}
