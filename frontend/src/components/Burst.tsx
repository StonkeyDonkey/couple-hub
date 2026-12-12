import { useEffect, useState } from 'react'

/** Little hearts (or any emoji) that float up from where you tapped. */
export function useBurst() {
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number; emoji: string }[]>([])
  const fire = (x: number, y: number, emoji: string) => {
    const id = Date.now() + Math.random()
    setBursts((b) => [...b, { id, x, y, emoji }])
    setTimeout(() => setBursts((b) => b.filter((p) => p.id !== id)), 900)
  }
  const layer = (
    <div className="burst-layer" aria-hidden>
      {bursts.map((b) => [0, 1, 2, 3, 4].map((i) => (
        <span key={`${b.id}-${i}`} className="burst" style={{ left: b.x, top: b.y, ['--dx' as string]: `${(i - 2) * 18}px`, animationDelay: `${i * 40}ms` }}>{b.emoji}</span>
      )))}
    </div>
  )
  return { fire, layer }
}

/** Confetti rain for milestones. Shows once per day per message. */
export function Confetti({ storageKey }: { storageKey: string }) {
  const [show, setShow] = useState(() => localStorage.getItem(storageKey) !== '1')
  useEffect(() => {
    if (!show) return
    localStorage.setItem(storageKey, '1')
    const id = setTimeout(() => setShow(false), 4000)
    return () => clearTimeout(id)
  }, [show, storageKey])
  if (!show) return null
  const colors = ['#e0457b', '#f7c6d4', '#ffd166', '#9bdeac', '#a0c4ff', '#ffadad']
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 40 }, (_, i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 10) * 120}ms`, animationDuration: `${2200 + (i % 7) * 250}ms` }} />
      ))}
    </div>
  )
}
