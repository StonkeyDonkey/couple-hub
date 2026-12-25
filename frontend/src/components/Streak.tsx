import { t } from '../strings'
import type { SharedStreak, Streak as StreakDays } from '../streaks'
import type { User } from '../api'
import { partnerOf } from '../people'
import Icon from './Icon'

/** What a streak that needs both of them still needs today, said to `me`. */
export function sharedStreakHint(s: SharedStreak, me: User, partnerName: string, words: typeof t.streak.notes = t.streak.notes): string {
  if (s.doneToday) return words.done
  if (s.sentToday.has(me)) return words.waiting(partnerName)
  if (s.sentToday.has(partnerOf(me))) return words.yourTurn(partnerName)
  return s.count ? words.todo : words.start
}

/** A streak with its flame: lit once today counts, an outline while today is still to do. */
export default function Streak({ streak, title, hint, extra }: { streak: StreakDays; title: string; hint: string; extra?: string }) {
  return (
    <section className="card streak">
      <span className={streak.doneToday ? 'flame lit' : 'flame'}><Icon name="flame" size={30} /></span>
      <div className="grow">
        <span className="strong">{title}</span>
        <span className="muted small">{hint}</span>
        {extra && <span className="small streak-extra">{extra}</span>}
      </div>
      <span className="big-number" aria-label={t.streak.days(streak.count)}>{streak.count}</span>
    </section>
  )
}
