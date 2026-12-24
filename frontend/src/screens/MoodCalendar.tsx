import { useState } from 'react'
import { useStore } from '../store'
import { t } from '../strings'
import { monthDays, monthLabel, shiftMonth, todayCairo, weekdayIndex } from '../dates'
import { nameOf } from '../people'
import type { User } from '../api'
import type { Mood } from '../types'
import Icon from '../components/Icon'
import MoodFace from '../components/MoodFace'

function Month({ user, ym, moods }: { user: User; ym: string; moods: Mood[] }) {
  const { names } = useStore()
  const days = monthDays(ym)
  const byDate = new Map(moods.filter((m) => m.user === user).map((m) => [m.date, m]))
  const today = todayCairo()
  return (
    <section className="card">
      <h2 className="card-title">{nameOf(user, names)}</h2>
      <div className="cal-grid">
        {t.calendar.weekdays.map((w) => <div key={w} className="cal-head">{w}</div>)}
        {Array.from({ length: weekdayIndex(days[0]) }, (_, i) => <div key={`blank-${i}`} />)}
        {days.map((d) => {
          const m = byDate.get(d)
          return (
            <div key={d} className={d === today ? 'cal-day today' : 'cal-day'}
              title={m ? `${t.moods[m.mood]}${m.note ? ' — ' + m.note : ''}` : t.calendar.noMood}>
              <span className="cal-num">{Number(d.slice(8))}</span>
              <span className="cal-mood" aria-label={m ? t.moods[m.mood] : t.calendar.noMood}>{m ? <MoodFace mood={m.mood} size={26} /> : ''}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default function MoodCalendar({ onBack }: { onBack: () => void }) {
  const { data, session } = useStore()
  const [ym, setYm] = useState(todayCairo().slice(0, 7))
  const moods = Object.values(data.Moods)
  const order: User[] = session.user === 'her' ? ['her', 'faris'] : ['faris', 'her']
  return (
    <div>
      <div className="screen-head">
        <button className="link-button back" onClick={onBack}><Icon name="chevronLeft" />{t.tabs.home}</button>
        <h1>{t.calendar.title}</h1>
      </div>
      <div className="month-nav">
        <button className="icon-button" onClick={() => setYm(shiftMonth(ym, -1))} aria-label={t.calendar.prev}><Icon name="chevronLeft" size={22} /></button>
        <strong>{monthLabel(ym)}</strong>
        <button className="icon-button" onClick={() => setYm(shiftMonth(ym, 1))} aria-label={t.calendar.next}
          disabled={ym >= todayCairo().slice(0, 7)}><Icon name="chevronRight" size={22} /></button>
      </div>
      {order.map((u) => <Month key={u} user={u} ym={ym} moods={moods} />)}
    </div>
  )
}
