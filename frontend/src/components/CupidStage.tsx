import { useRef, useState } from 'react'
import cupid from '../assets/cupid.svg?raw'
import arrow from '../assets/arrow.svg?raw'
import type { MoodName } from '../types'
import { useStore } from '../store'
import { t } from '../strings'
import { todayCairo } from '../dates'
import { nameOf, partnerOf } from '../people'
import { arrowsOn } from '../streaks'
import Avatar from './Avatar'
import { useFlutter } from './Burst'

const FLIGHT_MS = 450 // the same as .arrow.flying in styles.css
const middle = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }

/** Cupid flying over the corner of the mood card. Every tap shoots an arrow into the avatar's heart; one stays there until midnight. */
export default function CupidStage({ mood }: { mood?: MoodName }) {
  const { session, data, names, save } = useStore()
  const me = session.user
  const name = nameOf(partnerOf(me), names)
  const today = todayCairo()
  const count = arrowsOn(Object.values(data.Arrows), me, today)
  const [flying, setFlying] = useState<{ id: number; x: number; y: number }[]>([])
  const bow = useRef<HTMLButtonElement>(null)
  const target = useRef<HTMLDivElement>(null)
  const { fire, layer } = useFlutter()

  function shoot(e: React.MouseEvent) {
    e.stopPropagation() // the card under him opens the mood calendar
    const from = middle(bow.current!.querySelector('.arr')!)
    const to = middle(target.current!.querySelector('.arrow')!)
    const id = Date.now() + Math.random()
    setFlying((f) => [...f, { id, x: from.x - to.x, y: from.y - to.y }])
    let failed = false
    save('Arrows', { id: `arrow-${me}-${today}`, date: today, count: count + 1 }).then((saved) => { failed = !saved })
    setTimeout(() => {
      setFlying((f) => f.filter((a) => a.id !== id))
      const avatar = target.current?.querySelector('.avatar')
      if (failed || !avatar) return // offline: it wasn't counted, so no butterflies
      navigator.vibrate?.(30)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) avatar.animate({ transform: ['scale(1)', 'scale(1.07)', 'scale(0.98)', 'scale(1)'] }, 400)
      const r = avatar.getBoundingClientRect()
      fire(r.left + r.width / 2, r.top + r.height * 0.74)
    }, FLIGHT_MS)
  }

  // Our own drawings, bundled with the app, so putting them in as they are is safe.
  return (
    <>
      <div className="target" ref={target}>
        <Avatar user={partnerOf(me)} mood={mood} size={110} label={name} />
        <span className="arrow" hidden={count <= flying.length} dangerouslySetInnerHTML={{ __html: arrow }} />
        {flying.map((a) => (
          <span key={a.id} className="arrow flying" style={{ ['--x' as string]: `${a.x}px`, ['--y' as string]: `${a.y}px` }} dangerouslySetInnerHTML={{ __html: arrow }} />
        ))}
      </div>
      <button className={flying.length ? 'cupid fired' : 'cupid'} ref={bow} onClick={shoot} aria-label={t.streak.shoot(name)} dangerouslySetInnerHTML={{ __html: cupid }} />
      {layer}
    </>
  )
}
