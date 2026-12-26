import { useState } from 'react'
import { useStore } from '../../store'
import { newId } from '../../api'
import { todayCairo } from '../../dates'
import { liveEpisodes, nextEpisode, seasons, statusesFor } from '../../reading'
import { t } from '../../strings'
import type { Episode, Reflection, Show } from '../../types'
import Sheet from '../Sheet'
import Cover from '../Cover'
import Stars from '../Stars'
import Thread, { HeartButton } from '../Thread'
import Icon from '../Icon'

type Target = { scope: Reflection['scope']; season: number | null; number: number | null }

export default function ShowSheet({ showId, onClose }: { showId: string; onClose: () => void }) {
  const { data, session } = useStore()
  const [reflecting, setReflecting] = useState<Target | null>(null)
  const show = data.Shows[showId]
  if (!show || show.deleted) return null
  if (reflecting) return <ReflectSheet show={show} target={reflecting} onClose={() => setReflecting(null)} />
  return <ShowView show={show} canEdit={session.user === 'her'} onClose={onClose} onReflect={setReflecting} />
}

export function tickEpisode(save: ReturnType<typeof useStore>['save'], e: Episode, watched: boolean) {
  return save('Episodes', { id: e.id, watchedAt: watched ? new Date().toISOString() : '' })
}

function ShowView({ show, canEdit, onClose, onReflect }: { show: Show; canEdit: boolean; onClose: () => void; onReflect: (t: Target) => void }) {
  const { data, save, remove } = useStore()
  const eps = liveEpisodes(Object.values(data.Episodes), show.id)
  const groups = seasons(eps)
  const next = nextEpisode(eps, todayCairo())
  const [openSeason, setOpenSeason] = useState<number | null>(next?.season ?? groups[0]?.season ?? null)
  const reflections = Object.values(data.Reflections).filter((r) => !r.deleted && r.showId === show.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const watched = eps.filter((e) => e.watchedAt).length
  const movie = show.kind === 'movie'
  const statusNames = movie ? t.watch.movieStatuses : t.watch.statuses
  const whole = movie ? t.watch.wholeMovie : t.watch.scope.show

  return (
    <Sheet title={show.title} onClose={onClose}>
      <div className="book-head">
        <Cover url={show.posterUrl} kind={movie ? 'film' : 'tv'} big />
        <div className="grow">
          <div className="muted small">{statusNames[show.status]}{eps.length ? ` · ${watched}/${eps.length}` : ''}</div>
          {eps.length > 0 && <div className="progress"><div className="progress-fill" style={{ width: `${Math.round((watched / eps.length) * 100)}%` }} /></div>}
          {canEdit ? <Stars value={show.rating} onChange={(v) => save('Shows', { id: show.id, rating: v })} /> : <Stars value={show.rating} />}
          {next && <div className="small strong">{t.watch.next(next.season, next.number)}{next.title ? ` · ${next.title}` : ''}</div>}
          {!next && eps.length > 0 && <div className="small">{t.watch.allWatched}</div>}
        </div>
      </div>

      {canEdit && next && <button className="primary-button wide" onClick={() => tickEpisode(save, next, true)}>{t.watch.nextButton}</button>}

      {canEdit && (
        <>
          <div className="label">{t.watch.status}</div>
          <div className="seg">
            {statusesFor(movie).map((s) => (
              <button key={s} className={show.status === s ? 'seg-btn active' : 'seg-btn'} onClick={() => save('Shows', { id: show.id, status: s })}>{statusNames[s]}</button>
            ))}
          </div>
        </>
      )}

      {groups.map((g) => (
        <section key={g.season} className="season">
          <button className="season-head" onClick={() => setOpenSeason(openSeason === g.season ? null : g.season)} aria-expanded={openSeason === g.season}>
            <strong className="grow">{t.watch.season(g.season)}</strong>
            <span className="muted small">{t.watch.seasonProgress(g.watched, g.episodes.length)}</span>
            <span aria-hidden>{openSeason === g.season ? '▾' : '▸'}</span>
          </button>
          <div className="progress thin"><div className="progress-fill" style={{ width: `${Math.round((g.watched / g.episodes.length) * 100)}%` }} /></div>
          {openSeason === g.season && (
            <>
              <ul className="ep-list">
                {g.episodes.map((e) => (
                  <li key={e.id} className="ep-row">
                    <label className="check-row grow">
                      <input type="checkbox" checked={!!e.watchedAt} disabled={!canEdit} onChange={(ev) => tickEpisode(save, e, ev.target.checked)} />
                      <span><span className="muted tiny">{e.number}.</span> {e.title || t.watch.episodeLabel(e.season, e.number)}</span>
                    </label>
                    {canEdit && <button className="icon-button" aria-label={t.watch.reflect} onClick={() => onReflect({ scope: 'episode', season: e.season, number: e.number })}><Icon name="pen" /></button>}
                  </li>
                ))}
              </ul>
              {canEdit && (
                <div className="row tight">
                  {g.watched < g.episodes.length
                    ? <button className="secondary-button grow" onClick={() => g.episodes.filter((e) => !e.watchedAt).forEach((e) => tickEpisode(save, e, true))}>{t.watch.markSeason}</button>
                    : <button className="secondary-button grow" onClick={() => g.episodes.forEach((e) => tickEpisode(save, e, false))}>{t.watch.unmarkSeason}</button>}
                  <button className="secondary-button" onClick={() => onReflect({ scope: 'season', season: g.season, number: null })}><Icon name="pen" size={16} />{t.watch.scope.season}</button>
                </div>
              )}
            </>
          )}
        </section>
      ))}

      <h3 className="label">{t.watch.reflections}</h3>
      {canEdit && <button className="secondary-button wide" onClick={() => onReflect({ scope: 'show', season: null, number: null })}>{t.watch.reflect} · {whole}</button>}
      {reflections.length === 0 && <p className="muted small">{t.watch.noReflections}</p>}
      {reflections.map((r) => (
        <article key={r.id} className="card reflection">
          <div className="row tight">
            <strong className="grow">{r.emoji} {r.scope === 'show' ? whole : r.scope === 'season' ? t.watch.season(r.season!) : t.watch.episodeLabel(r.season!, r.number!)}</strong>
            <Stars value={r.rating} />
          </div>
          {r.text && <p className="reflection-text" dir="auto">{r.text}</p>}
          <div className="row tight">
            <HeartButton table="Reflections" row={r} />
            <span className="grow" />
            {canEdit && <button className="icon-button" aria-label={t.delete} onClick={() => confirm(t.watch.deleteReflection) && remove('Reflections', r.id)}><Icon name="trash" /></button>}
          </div>
          <Thread table="Reflections" row={r} />
        </article>
      ))}

      {canEdit && (
        <div className="center">
          <button className="danger-button" onClick={() => { if (confirm(movie ? t.watch.deleteMovie : t.watch.deleteShow)) { remove('Shows', show.id); onClose() } }}>{t.delete}</button>
        </div>
      )}
    </Sheet>
  )
}

const MOOD_EMOJI = ['😍', '🥹', '😂', '😱', '😢', '😡', '🤯', '😴']

function ReflectSheet({ show, target, onClose }: { show: Show; target: Target; onClose: () => void }) {
  const { save } = useStore()
  const [scope, setScope] = useState(target.scope)
  const [text, setText] = useState('')
  const [rating, setRating] = useState<number | null>(null)
  const [emoji, setEmoji] = useState('')
  const label = scope === 'show' ? show.title : scope === 'season' ? t.watch.season(target.season!) : t.watch.episodeLabel(target.season!, target.number!)
  const scopes = (['episode', 'season', 'show'] as const).filter((s) => s === 'show' || (s === 'season' && target.season !== null) || (s === 'episode' && target.number !== null))
  function submit() {
    save('Reflections', { id: newId(), showId: show.id, scope, season: scope === 'show' ? null : target.season, number: scope === 'episode' ? target.number : null,
      text: text.trim(), rating, emoji })
    onClose()
  }
  return (
    <Sheet title={t.watch.reflectTitle} onClose={onClose}>
      {scopes.length > 1 && (
        <div className="seg">
          {scopes.map((s) => <button key={s} className={scope === s ? 'seg-btn active' : 'seg-btn'} onClick={() => setScope(s)}>{t.watch.scope[s]}</button>)}
        </div>
      )}
      <div className="strong">{label}</div>
      <div className="label">{t.read.rating}</div>
      <Stars value={rating} onChange={setRating} />
      <div className="label">{t.watch.mood}</div>
      <div className="emoji-row">
        {MOOD_EMOJI.map((e) => <button key={e} className={emoji === e ? 'emoji-pick active' : 'emoji-pick'} onClick={() => setEmoji(emoji === e ? '' : e)} aria-pressed={emoji === e}>{e}</button>)}
      </div>
      <textarea className="input textarea" dir="auto" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.watch.reflectionHint} maxLength={5000} />
      <button className="primary-button wide" onClick={submit} disabled={!text.trim() && !rating && !emoji}>{t.save}</button>
    </Sheet>
  )
}
