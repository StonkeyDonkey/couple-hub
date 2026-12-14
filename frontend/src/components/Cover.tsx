import { useState } from 'react'
import Icon from './Icon'

/** Book cover or show poster; falls back to an emoji when there is none or it fails to load. */
/** A book cover or show poster; without one, a soft placeholder with a book or TV icon. */
export default function Cover({ url, kind, big }: { url: string; kind: 'book' | 'tv'; big?: boolean }) {
  const [failed, setFailed] = useState(false)
  const cls = big ? 'book-cover big' : 'book-cover'
  if (!url || failed) return <span className={cls + ' blank'} aria-hidden><Icon name={kind} size={big ? 32 : 22} /></span>
  return <img className={cls} src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
}
