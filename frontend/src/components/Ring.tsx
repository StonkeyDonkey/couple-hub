import type { ReactNode } from 'react'
import type { Level } from '../money'

const COLORS: Record<Level, string> = { ok: '#57b77a', warn: '#f0a531', over: '#d64545' }

/** A progress ring: how much of a category's limit is used. */
export default function Ring({ pct, level, size = 64, children }: { pct: number; level: Level; size?: number; children?: ReactNode }) {
  const stroke = 7
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const shown = Math.min(Math.max(pct, 0), 1)
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f3dce4" strokeWidth={stroke} />
        {shown > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={COLORS[level]} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${c * shown} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  )
}
