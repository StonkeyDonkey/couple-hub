import type { MoodName } from '../types'

/**
 * A little drawn face for each mood, in the app's soft palette, so moods look like part of
 * the app instead of the phone's emoji. Each face is a pastel circle with simple features.
 */
const FILL: Record<MoodName, string> = {
  happy: '#ffe3a3', loved: '#ffc2d4', excited: '#ffd0a8', tired: '#ddd6f7',
  stressed: '#f9d4c9', sad: '#c9def5', sick: '#cdeccd',
}

const INK = '#5a1838'
const BLUSH = '#f28aab'

function Features({ mood }: { mood: MoodName }) {
  const dots = <><circle cx="9" cy="10.5" r="1.15" fill={INK} /><circle cx="15" cy="10.5" r="1.15" fill={INK} /></>
  const cheeks = <><circle cx="7" cy="13.6" r="1.3" fill={BLUSH} opacity=".55" /><circle cx="17" cy="13.6" r="1.3" fill={BLUSH} opacity=".55" /></>
  const line = { stroke: INK, strokeWidth: 1.5, strokeLinecap: 'round' as const, fill: 'none' }
  switch (mood) {
    case 'happy':
      return <>{dots}{cheeks}<path d="M9 14a3.5 3.5 0 0 0 6 0" {...line} /></>
    case 'loved':
      return <>
        <path d="M9 12.2s-2-1.2-2-2.5a1 1 0 0 1 2-.4 1 1 0 0 1 2 .4c0 1.3-2 2.5-2 2.5z" fill="#e0457b" />
        <path d="M15 12.2s-2-1.2-2-2.5a1 1 0 0 1 2-.4 1 1 0 0 1 2 .4c0 1.3-2 2.5-2 2.5z" fill="#e0457b" />
        {cheeks}<path d="M9.5 14.6a3 3 0 0 0 5 0" {...line} /></>
    case 'excited':
      return <>
        <path d="M7.6 10.8q1.4-1.8 2.8 0M13.6 10.8q1.4-1.8 2.8 0" {...line} />
        {cheeks}<path d="M8.8 13.4h6.4a3.2 3.2 0 0 1-6.4 0z" fill={INK} /></>
    case 'tired':
      return <>
        <path d="M7.8 11h2.6M13.6 11h2.6" {...line} />
        <circle cx="12" cy="15.2" r="1.2" {...line} />
        <path d="M16.5 5.5h2l-2 2h2" {...line} strokeWidth={1.2} /></>
    case 'stressed':
      return <>
        <path d="m8 9.6 2 1-2 1M16 9.6l-2 1 2 1" {...line} />
        <path d="M8.5 15.2q.9-.9 1.75 0t1.75 0 1.75 0 1.75 0" {...line} /></>
    case 'sad':
      return <>{dots}
        <path d="M9.3 15.8a3.2 3.2 0 0 1 5.4 0" {...line} />
        <path d="M7.8 12.6q-.8 1.2 0 1.8.8-.6 0-1.8z" fill="#7fb2e5" /></>
    case 'sick':
      return <>{dots}
        <path d="M9 15h6" {...line} />
        <path d="M15.5 16.5 19 13" stroke="#e0457b" strokeWidth={1.6} strokeLinecap="round" /></>
  }
}

export default function MoodFace({ mood, size = 28, label }: { mood: MoodName; size?: number; label?: string }) {
  return (
    <svg className="mood-face" width={size} height={size} viewBox="0 0 24 24" role={label ? 'img' : undefined}
      aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="12" cy="12" r="10" fill={FILL[mood]} stroke={INK} strokeOpacity=".18" strokeWidth="1" />
      <Features mood={mood} />
    </svg>
  )
}
