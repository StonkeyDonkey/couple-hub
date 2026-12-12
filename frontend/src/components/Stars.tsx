/** 1–5 stars. Read-only when onChange is missing. Tapping the current value clears it. */
export default function Stars({ value, onChange }: { value: number | null; onChange?: (v: number | null) => void }) {
  return (
    <span className="stars" role={onChange ? 'radiogroup' : undefined} aria-label={value ? `${value} of 5` : undefined}>
      {[1, 2, 3, 4, 5].map((n) => onChange ? (
        <button key={n} type="button" className={value && n <= value ? 'star on' : 'star'} role="radio" aria-checked={value === n}
          aria-label={`${n}`} onClick={() => onChange(value === n ? null : n)}>★</button>
      ) : (
        <span key={n} className={value && n <= value ? 'star on' : 'star'} aria-hidden>★</span>
      ))}
    </span>
  )
}
