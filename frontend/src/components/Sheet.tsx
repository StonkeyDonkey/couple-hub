import { useEffect, useRef, type ReactNode } from 'react'
import { t } from '../strings'
import Icon from './Icon'

/**
 * A bottom sheet that slides up over the screen.
 * On iPhone the keyboard covers the bottom of the screen without resizing the page, so the sheet
 * follows the visible area (window.visualViewport) and stays above the keyboard.
 */
export default function Sheet({ title, onClose, children }: { title?: string; onClose: () => void; children: ReactNode }) {
  const backdrop = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const vv = window.visualViewport
    const fit = () => {
      const el = backdrop.current
      if (!el || !vv) return
      el.style.top = `${vv.offsetTop}px`
      el.style.height = `${vv.height}px`
      el.style.bottom = 'auto'
      // When the keyboard is open the visible area is much shorter than the screen.
      el.classList.toggle('keyboard-open', window.innerHeight - vv.height > 120)
    }
    // Keep the box being typed in visible once the keyboard has finished opening.
    const onFocus = (e: FocusEvent) => {
      const target = e.target as HTMLElement
      if (!target.matches('input, textarea, select')) return
      setTimeout(() => target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
    }
    fit()
    vv?.addEventListener('resize', fit)
    vv?.addEventListener('scroll', fit)
    const s = sheet.current
    s?.addEventListener('focusin', onFocus)
    return () => {
      document.body.style.overflow = prev
      vv?.removeEventListener('resize', fit)
      vv?.removeEventListener('scroll', fit)
      s?.removeEventListener('focusin', onFocus)
    }
  }, [])

  return (
    <div className="sheet-backdrop" ref={backdrop} onClick={onClose}>
      <div className="sheet" ref={sheet} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label={t.close}><Icon name="close" /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}
