import { useState } from 'react'

/** Book cover or show poster; falls back to an emoji when there is none or it fails to load. */
export default function Cover({ url, emoji, big }: { url: string; emoji: string; big?: boolean }) {
  const [failed, setFailed] = useState(false)
  const cls = big ? 'book-cover big' : 'book-cover'
  if (!url || failed) return <span className={cls + ' blank'} aria-hidden>{emoji}</span>
  return <img className={cls} src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
}
