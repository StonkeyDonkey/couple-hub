import { useState } from 'react'
import { useStore } from '../../store'
import { t } from '../../strings'
import { daysUntil, formatDay, todayCairo, upcoming, yearsOn, type Countdown } from '../../dates'
import type { DateKind, DateRow } from '../../types'
import Sheet from '../Sheet'
import Icon from '../Icon'

const EMOJIS = ['💗', '💍', '🎂', '✈️', '🏖️', '📚', '🎓', '🎉', '🍽️', '🎬']

export function whenText(days: number): string {
  if (days < 0) return t.dates.daysAgo(-days)
  return days === 0 ? t.dates.today : days === 1 ? t.dates.tomorrow : t.dates.inDays(days)
}

export function CountdownCard({ c, onOpen }: { c: Countdown<DateRow>; onOpen?: () => void }) {
  const years = c.item.repeatsYearly && c.item.kind !== 'countdown' ? yearsOn(c.item.date, c.next) : 0
  return (
    <button className={c.days === 0 ? 'countdown today' : 'countdown'} onClick={onOpen}>
      <span className="countdown-emoji" aria-hidden>{c.item.emoji || '💗'}</span>
      <span className="grow">
        <span className="item-title"><bdi>{c.item.title}</bdi></span>
        <span className="muted small">{formatDay(c.next)}{years > 0 && ` · ${t.dates.years(c.item.kind, years)}`}</span>
      </span>
      <span className="countdown-days">{whenText(c.days)}</span>
    </button>
  )
}

export default function Countdowns() {
  const { data } = useStore()
  const [editing, setEditing] = useState<DateRow | 'new' | null>(null)
  const today = todayCairo()
  const rows = Object.values(data.Dates).filter((d) => !d.deleted)
  const list = upcoming(rows, today)
  const past = rows.filter((d) => !d.repeatsYearly && d.date < today).sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div>
      <button className="primary-button wide" onClick={() => setEditing('new')}><Icon name="plus" size={18} />{t.dates.add}</button>
      {list.length === 0 && past.length === 0 && <p className="muted center empty">{t.dates.empty}</p>}
      <div className="countdown-list">
        {list.map((c) => <CountdownCard key={c.item.id} c={c} onOpen={() => setEditing(c.item)} />)}
      </div>
      {past.length > 0 && (
        <>
          <h2 className="section-title">{t.dates.past}</h2>
          <div className="countdown-list past">
            {past.map((d) => (
              <CountdownCard key={d.id} c={{ item: d, next: d.date, days: daysUntil(d.date, today) }} onOpen={() => setEditing(d)} />
            ))}
          </div>
        </>
      )}
      {editing && <DateSheet row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function DateSheet({ row, onClose }: { row: DateRow | null; onClose: () => void }) {
  const { save, remove } = useStore()
  const [title, setTitle] = useState(row?.title || '')
  const [date, setDate] = useState(row?.date || '')
  const [emoji, setEmoji] = useState(row?.emoji || '💗')
  const [kind, setKind] = useState<DateKind>((row?.kind as DateKind) || 'countdown')
  const [repeats, setRepeats] = useState(row ? row.repeatsYearly : false)
  const [error, setError] = useState('')

  function pickKind(k: DateKind) {
    setKind(k)
    // Anniversaries and birthdays come back every year.
    setRepeats(k !== 'countdown')
    if (!row && k === 'birthday' && emoji === '💗') setEmoji('🎂')
    if (!row && k === 'anniversary' && emoji === '💗') setEmoji('💍')
  }

  function submit() {
    if (!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError(t.dates.need); return }
    save('Dates', { ...(row ? { id: row.id } : {}), title: title.trim(), date, emoji, kind, repeatsYearly: repeats })
    onClose()
  }

  return (
    <Sheet title={row ? t.dates.editTitle : t.dates.newTitle} onClose={onClose}>
      <div className="seg" role="tablist">
        {(['countdown', 'anniversary', 'birthday'] as DateKind[]).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'seg-btn active' : 'seg-btn'} onClick={() => pickKind(k)}>{t.dates.kinds[k]}</button>
        ))}
      </div>
      <label className="label">{t.dates.titleLabel}
        <input className="input" value={title} maxLength={80} placeholder={t.dates.titlePlaceholder} onChange={(e) => { setTitle(e.target.value); setError('') }} autoFocus={!row} />
      </label>
      <label className="label">{t.dates.dateLabel}
        <input className="input" type="date" value={date} onChange={(e) => { setDate(e.target.value); setError('') }} />
      </label>
      <div className="label">{t.dates.emojiLabel}</div>
      <div className="emoji-row">
        {EMOJIS.map((e) => (
          <button key={e} className={emoji === e ? 'emoji-pick active' : 'emoji-pick'} aria-pressed={emoji === e} onClick={() => setEmoji(e)}>{e}</button>
        ))}
      </div>
      <label className="check-row">
        <input type="checkbox" checked={repeats} onChange={(e) => setRepeats(e.target.checked)} /> {t.dates.repeats}
      </label>
      <p className="error" role="alert">{error}</p>
      <button className="primary-button wide" onClick={submit}>{t.save}</button>
      {row && (
        <button className="danger-button wide" onClick={() => { if (window.confirm(t.dates.deleteConfirm)) { remove('Dates', row.id); onClose() } }}>{t.delete}</button>
      )}
    </Sheet>
  )
}
