import type { Names, User } from './api'
import { useStore } from './store'
import { todayCairo } from './dates'
import type { Mood } from './types'

export const partnerOf = (u: User): User => (u === 'her' ? 'faris' : 'her')

/** Short display name: her nickname, or Faris's name. */
export function nameOf(u: User, names: Names): string {
  return u === 'her' ? names.herNickname || names.herName : names.farisName
}

export function useTodayMood(user: User): Mood | undefined {
  const { data } = useStore()
  const today = todayCairo()
  return Object.values(data.Moods).find((m) => m.user === user && m.date === today)
}
