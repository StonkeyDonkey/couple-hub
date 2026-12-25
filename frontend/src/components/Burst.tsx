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

// Where each one flies to (from the middle), its size, colour and head start.
const FLUTTER = [
  { fly: true, x: -84, y: -88, size: 48, color: '#ffd3df', wait: 0 },
  { fly: false, x: -36, y: -66, size: 26, color: '#ff6f8f', wait: 60 },
  { fly: true, x: 56, y: -108, size: 40, color: '#ffd98a', wait: 90 },
  { fly: false, x: 24, y: -52, size: 20, color: '#ffc2d1', wait: 0 },
  { fly: true, x: -18, y: -136, size: 34, color: '#ff9db8', wait: 170 },
  { fly: false, x: -92, y: -24, size: 20, color: '#ffc2d1', wait: 120 },
  { fly: false, x: 70, y: -40, size: 25, color: '#ff6f8f', wait: 150 },
]
const INK = '#3d0f28'

/** Butterflies and hearts, drawn like Cupid, that flutter up and out of one spot. */
export function useFlutter() {
  const [spots, setSpots] = useState<{ id: number; x: number; y: number }[]>([])
  const fire = (x: number, y: number) => {
    const id = Date.now() + Math.random()
    setSpots((s) => [...s.slice(-3), { id, x, y }]) // at most 4 at once, so fast tapping stays smooth
    setTimeout(() => setSpots((s) => s.filter((p) => p.id !== id)), 2000)
  }
  const wing = (color: string) => (
    <g className="wing">
      <path d="M3,-3 C10,-34 44,-44 50,-24 C54,-8 34,4 6,4 C30,4 38,20 28,31 C17,41 5,26 3,8Z" fill={color} stroke={INK} strokeWidth="8" strokeLinejoin="round" />
      <circle cx="33" cy="-19" r="6.5" fill="#fff" />
    </g>
  )
  const layer = (
    <div className="burst-layer" aria-hidden>
      {spots.map((s) => FLUTTER.map((f, i) => (
        <span key={`${s.id}-${i}`} className="flutter" style={{ left: s.x, top: s.y, ['--x' as string]: `${f.x}px`, ['--y' as string]: `${f.y}px`, animationDelay: `${f.wait}ms` }}>
          <svg viewBox="-60 -56 120 112" width={f.size} height={f.size} style={{ animationDelay: `${f.wait}ms` }}>
            {f.fly ? (
              <>
                {wing(f.color)}
                <g transform="scale(-1 1)">{wing(f.color)}</g>
                <path d="M0,-14 V22" stroke={INK} strokeWidth="11" strokeLinecap="round" />
                <path d="M-1,-18 q-3,-14 -13,-17 M1,-18 q3,-14 13,-17" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
              </>
            ) : (
              <path d="M0,40 C-36,15 -48,-4 -48,-22 C-48,-38 -36,-47 -23,-47 C-12,-47 -4,-41 0,-33 C4,-41 12,-47 23,-47 C36,-47 48,-38 48,-22 C48,-4 36,15 0,40Z" fill={f.color} stroke={INK} strokeWidth="11" strokeLinejoin="round" />
            )}
          </svg>
        </span>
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
