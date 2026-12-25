import { todayCairo } from './dates.ts'
import type { User } from './api'
import type { Arrow, Note, ReadingSession } from './types'

export type Streak = { count: number; doneToday: boolean }

/**
 * Days in a row, ending today. Today not done yet doesn't break it: there is time until midnight.
 * Days that `counts` leaves out are skipped: they neither add to the streak nor break it.
 */
function streak(days: Set<string>, today: string, counts: (day: string) => boolean = () => true): Streak {
  const doneToday = days.has(today)
  let count = 0
  for (let d = doneToday ? today : dayBefore(today); ; d = dayBefore(d)) {
    if (!counts(d)) continue
    if (!days.has(d)) return { count, doneToday }
    count++
  }
}

function dayBefore(day: string): string {
  return new Date(Date.parse(day + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10)
}

/** Her weekend: Thursday, Friday and Saturday. The reminder uses the same days (READING_REMINDERS in backend/core.js). */
export function isWeekend(day: string): boolean {
  return new Date(day + 'T12:00:00Z').getUTCDay() >= 4
}

/** A streak that needs both of them each day, and who has done today's part. */
export type SharedStreak = Streak & { sentToday: Set<User> }

/** Days in a row on which both of them sent a note or photo note. */
export function noteStreak(notes: Note[], today: string): SharedStreak {
  return sharedStreak(notes.filter((n) => !n.deleted).map((n) => ({ user: n.author, date: todayCairo(new Date(n.createdAt)) })), today)
}

/** Days in a row on which both of them shot an arrow. */
export function arrowStreak(arrows: Arrow[], today: string): SharedStreak {
  return sharedStreak(arrows.filter((a) => !a.deleted), today)
}

/** How many arrows `user` shot on `day`. */
export function arrowsOn(arrows: Arrow[], user: User, day: string): number {
  return arrows.find((a) => !a.deleted && a.user === user && a.date === day)?.count || 0
}

function sharedStreak(sent: { user: User; date: string }[], today: string): SharedStreak {
  const days: Record<User, Set<string>> = { faris: new Set(), her: new Set() }
  for (const s of sent) days[s.user].add(s.date)
  const both = new Set([...days.faris].filter((d) => days.her.has(d)))
  return { ...streak(both, today), sentToday: new Set((['faris', 'her'] as const).filter((u) => days[u].has(today))) }
}

/** Weekend days in a row with a reading session. */
export function readingStreak(sessions: ReadingSession[], today: string): Streak {
  return streak(new Set(sessions.filter((s) => !s.deleted).map((s) => s.date)), today, isWeekend)
}
