import { useState } from 'react'
import Icon from './Icon'

/** A book cover or show poster; without one, a soft placeholder with a book, TV or film icon. */
export default function Cover({ url, kind, big }: { url: string; kind: 'book' | 'tv' | 'film'; big?: boolean }) {
  const [failed, setFailed] = useState(false)
  const cls = big ? 'book-cover big' : 'book-cover'
  if (!url || failed) return <span className={cls + ' blank'} aria-hidden><Icon name={kind} size={big ? 32 : 22} /></span>
  return <img className={cls} src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
}
