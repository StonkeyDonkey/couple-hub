import { useEffect, useState } from 'react'

// The reading timer survives closing the app: it is just a start time saved on the phone.
const KEY = 'ourhub.readingTimer'
type Timer = { bookId: string; start: number }

export function getTimer(): Timer | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null }
}
export function startTimer(bookId: string) { localStorage.setItem(KEY, JSON.stringify({ bookId, start: Date.now() })); window.dispatchEvent(new Event('ourhub-timer')) }
export function stopTimer(): number {
  const t = getTimer()
  localStorage.removeItem(KEY)
  window.dispatchEvent(new Event('ourhub-timer'))
  return t ? Math.max(1, Math.round((Date.now() - t.start) / 60000)) : 0
}

/** Re-renders every second while a timer runs. */
export function useTimer(): { timer: Timer | null; elapsed: string } {
  const [timer, setTimer] = useState(getTimer)
  const [, tick] = useState(0)
  useEffect(() => {
    const on = () => setTimer(getTimer())
    window.addEventListener('ourhub-timer', on)
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => { window.removeEventListener('ourhub-timer', on); clearInterval(id) }
  }, [])
  const secs = timer ? Math.floor((Date.now() - timer.start) / 1000) : 0
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60
  const elapsed = (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(s).padStart(2, '0')
  return { timer, elapsed }
}
