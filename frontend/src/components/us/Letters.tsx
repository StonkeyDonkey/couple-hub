import { useState } from 'react'
import { useStore } from '../../store'
import { t } from '../../strings'
import { daysUntil, formatDay, timeAgo, todayCairo } from '../../dates'
import { nameOf, partnerOf } from '../../people'
import type { Letter } from '../../types'
import Sheet from '../Sheet'
import { whenText } from './Countdowns'
import Icon from '../Icon'

/** A letter for me that I may open now (but haven't). */
export function canOpen(l: Letter, today = todayCairo()): boolean {
  return !l.openedAt && (l.unlockType === 'anytime' || (!!l.unlockDate && l.unlockDate <= today))
}

export default function Letters() {
  const { data, session, names, showToast } = useStore()
  const me = session.user
  const partner = partnerOf(me)
  const [writing, setWriting] = useState<Letter | 'new' | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  const today = todayCairo()
  const all = Object.values(data.Letters).filter((l) => !l.deleted)
  // Ready ones first, then sealed by date, then opened (newest first).
  const rank = (l: Letter) => (canOpen(l, today) ? 0 : l.openedAt ? 2 : 1)
  const forMe = all.filter((l) => l.author !== me).sort((a, b) =>
    rank(a) - rank(b) || (rank(a) === 2 ? b.openedAt.localeCompare(a.openedAt) : (a.unlockDate || '').localeCompare(b.unlockDate || '')))
  const fromMe = all.filter((l) => l.author === me).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  function tapForMe(l: Letter) {
    if (l.openedAt) setReading(l.id)
    else if (canOpen(l, today)) setAsking(l.id)
    else showToast(t.letters.stillSealed)
  }

  function forMeLine(l: Letter) {
    if (l.openedAt) return t.letters.openedAgo(timeAgo(l.openedAt))
    if (l.unlockType === 'anytime') return t.letters.openAnytime
    if (l.unlockDate <= today) return t.letters.ready
    return t.letters.sealedUntil(formatDay(l.unlockDate), whenText(daysUntil(l.unlockDate, today)))
  }

  function fromMeLine(l: Letter) {
    if (l.openedAt) return t.letters.theyOpened(nameOf(partner, names), timeAgo(l.openedAt))
    if (l.unlockType === 'anytime') return t.letters.waitingAnytime(nameOf(partner, names))
    return l.unlockDate <= today ? t.letters.waitingReady(nameOf(partner, names)) : t.letters.waitingDate(formatDay(l.unlockDate))
  }

  return (
    <div>
      <button className="primary-button wide" onClick={() => setWriting('new')}><Icon name="pen" />{t.letters.write}</button>

      <h2 className="section-title">{t.letters.forYou}</h2>
      {forMe.length === 0 ? <p className="muted">{t.letters.emptyForYou(nameOf(partner, names))}</p> : (
        <div className="letter-list">
          {forMe.map((l) => {
            const state = l.openedAt ? 'opened' : canOpen(l, today) ? 'ready' : 'sealed'
            return (
              <button key={l.id} className={`letter ${state}`} onClick={() => tapForMe(l)} aria-disabled={state === 'sealed'}>
                <span className={`letter-icon ${state}`}><Icon name={state === 'opened' ? 'letterOpen' : state === 'ready' ? 'letter' : 'lock'} size={22} /></span>
                <span className="grow">
                  <span className="item-title"><bdi>{l.title}</bdi></span>
                  <span className="muted small">{forMeLine(l)}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      <h2 className="section-title">{t.letters.fromYou}</h2>
      {fromMe.length === 0 ? <p className="muted">{t.letters.emptyFromYou}</p> : (
        <div className="letter-list">
          {fromMe.map((l) => (
            <button key={l.id} className={l.openedAt ? 'letter mine opened' : 'letter mine'} onClick={() => (l.openedAt ? setReading(l.id) : setWriting(l))}>
              <span className={`letter-icon ${l.openedAt ? 'opened' : 'ready'}`}><Icon name={l.openedAt ? 'letterOpen' : 'letter'} size={22} /></span>
              <span className="grow">
                <span className="item-title"><bdi>{l.title}</bdi></span>
                <span className="muted small">{fromMeLine(l)}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {writing && <WriteSheet letter={writing === 'new' ? null : writing} onClose={() => setWriting(null)} />}
      {asking && <OpenSheet id={asking} onClose={() => setAsking(null)} onOpened={() => { setReading(asking); setAsking(null) }} />}
      {reading && data.Letters[reading] && <ReadSheet letter={data.Letters[reading]} onClose={() => setReading(null)} />}
    </div>
  )
}

function OpenSheet({ id, onClose, onOpened }: { id: string; onClose: () => void; onOpened: () => void }) {
  const { data, names, session, openLetter } = useStore()
  const [busy, setBusy] = useState(false)
  const l = data.Letters[id]
  if (!l) return null
  async function open() {
    setBusy(true)
    if (await openLetter(id)) onOpened()
    else setBusy(false)
  }
  return (
    <Sheet title={l.title} onClose={onClose}>
      <div className="envelope"><Icon name="letter" size={56} /></div>
      <p className="center strong">{t.letters.openQuestion}</p>
      <p className="center muted small">{t.letters.openNote(nameOf(partnerOf(session.user), names))}</p>
      <button className="primary-button wide" onClick={open} disabled={busy}>{busy ? t.letters.opening : t.letters.open}</button>
    </Sheet>
  )
}

function ReadSheet({ letter, onClose }: { letter: Letter; onClose: () => void }) {
  const { names } = useStore()
  return (
    <Sheet title={letter.title} onClose={onClose}>
      <div className="letter-paper">
        <p className="letter-body" dir="auto">{letter.body}</p>
        <p className="letter-sign">{t.letters.from(nameOf(letter.author, names))}</p>
      </div>
    </Sheet>
  )
}

function WriteSheet({ letter, onClose }: { letter: Letter | null; onClose: () => void }) {
  const { save, remove } = useStore()
  const [title, setTitle] = useState(letter?.title || '')
  const [body, setBody] = useState(letter?.body || '')
  const [unlockType, setUnlockType] = useState<'anytime' | 'date'>(letter?.unlockType || 'anytime')
  const [unlockDate, setUnlockDate] = useState(letter?.unlockDate || '')
  const [error, setError] = useState('')

  function submit() {
    if (!title.trim() || !body.trim() || (unlockType === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(unlockDate))) { setError(t.letters.need); return }
    save('Letters', { ...(letter ? { id: letter.id } : {}), title: title.trim(), body, unlockType, unlockDate: unlockType === 'date' ? unlockDate : '', openedAt: '' })
    onClose()
  }

  return (
    <Sheet title={letter ? t.letters.editTitle : t.letters.newTitle} onClose={onClose}>
      <label className="label">{t.letters.titleLabel}
        <input className="input" value={title} maxLength={120} placeholder={t.letters.titlePlaceholder} onChange={(e) => { setTitle(e.target.value); setError('') }} autoFocus={!letter} />
      </label>
      <div className="label">{t.letters.unlockLabel}</div>
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={unlockType === 'anytime'} className={unlockType === 'anytime' ? 'seg-btn active' : 'seg-btn'} onClick={() => setUnlockType('anytime')}>{t.letters.anytime}</button>
        <button role="tab" aria-selected={unlockType === 'date'} className={unlockType === 'date' ? 'seg-btn active' : 'seg-btn'} onClick={() => setUnlockType('date')}>{t.letters.onDate}</button>
      </div>
      {unlockType === 'date' && (
        <input className="input" type="date" value={unlockDate} min={todayCairo()} onChange={(e) => { setUnlockDate(e.target.value); setError('') }} aria-label={t.letters.onDate} />
      )}
      <textarea className="input textarea letter-input" rows={9} dir="auto" value={body} placeholder={t.letters.bodyPlaceholder} onChange={(e) => { setBody(e.target.value); setError('') }} />
      <p className="error" role="alert">{error}</p>
      <button className="primary-button wide" onClick={submit}>{t.save}</button>
      {letter && (
        <button className="danger-button wide" onClick={() => { if (window.confirm(t.letters.deleteConfirm)) { remove('Letters', letter.id); onClose() } }}>{t.delete}</button>
      )}
    </Sheet>
  )
}
