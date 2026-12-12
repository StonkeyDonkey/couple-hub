import type { User } from '../api'
import type { MoodName } from '../types'

const files = import.meta.glob('../assets/avatars/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

export function avatarUrl(user: User, mood: MoodName = 'happy'): string {
  const who = user === 'her' ? 'menna' : 'faris'
  return files[`../assets/avatars/${who}-${mood}.svg`] || files[`../assets/avatars/${who}-happy.svg`]
}

export default function Avatar({ user, mood, size = 120, label }: { user: User; mood?: MoodName; size?: number; label: string }) {
  // key={mood} replays the little pop animation whenever the mood changes
  return (
    <img key={mood} className="avatar" src={avatarUrl(user, mood)} alt={label}
      width={size} height={size * 1.2} style={{ width: size, height: size * 1.2 }} />
  )
}
