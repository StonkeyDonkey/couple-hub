import { t } from '../strings'
import type { noteStreak, Streak as StreakDays } from '../streaks'
import type { User } from '../api'
import { partnerOf } from '../people'
import Icon from './Icon'

/** What the note streak still needs today, said to `me`. */
export function noteStreakHint(s: ReturnType<typeof noteStreak>, me: User, partnerName: string): string {
  if (s.doneToday) return t.streak.notesDone
  if (s.sentToday.has(me)) return t.streak.notesWaiting(partnerName)
  if (s.sentToday.has(partnerOf(me))) return t.streak.notesYourTurn(partnerName)
  return s.count ? t.streak.notesTodo : t.streak.notesStart
}

/** A streak with its flame: lit once today counts, an outline while today is still to do. */
export default function Streak({ streak, title, hint }: { streak: StreakDays; title: string; hint: string }) {
  return (
    <section className="card streak">
      <span className={streak.doneToday ? 'flame lit' : 'flame'}><Icon name="flame" size={30} /></span>
      <div className="grow">
        <span className="strong">{title}</span>
        <span className="muted small">{hint}</span>
      </div>
      <span className="big-number" aria-label={t.streak.days(streak.count)}>{streak.count}</span>
    </section>
  )
}
