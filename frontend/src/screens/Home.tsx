import { useState } from 'react'
import { useStore } from '../store'
import { t } from '../strings'
import { anniversaryYears, daysTogether, isMilestone, timeAgo, todayCairo, upcoming } from '../dates'
import { CountdownCard } from '../components/us/Countdowns'
import { canOpen } from '../components/us/Letters'
import type { UsSection } from './Us'
import { nameOf, partnerOf, useTodayMood } from '../people'
import CupidStage from '../components/CupidStage'
import MoodPicker from '../components/MoodPicker'
import { Confetti, useFlutter } from '../components/Burst'
import NotifySheet from '../components/NotifySheet'
import LoveSheet from '../components/LoveSheet'
import type { LoveKind } from '../api'
import { pushState, turnOnPush } from '../push'
import NoteCard from '../components/NoteCard'
import { useMoney } from '../useMoney'
import { alerts, formatEGP } from '../money'
import NowCard from '../components/NowCard'
import Icon from '../components/Icon'
import MoodFace from '../components/MoodFace'
import { arrowsOn, arrowStreak, noteStreak } from '../streaks'
import Streak, { sharedStreakHint } from '../components/Streak'

export default function Home({ onOpenCalendar, onOpenUs, onOpenMoney, onOpenRead, onOpenWatch, onLogout }: {
  onOpenCalendar: () => void; onOpenUs: (section?: UsSection) => void; onOpenMoney: () => void; onOpenRead: () => void; onOpenWatch: () => void; onLogout: () => void
}) {
  const { session, data, names, startDate, save, api, showToast } = useStore()
  const me = session.user
  const partner = partnerOf(me)
  const myMood = useTodayMood(me)
  const partnerMood = useTodayMood(partner)
  const [editingMood, setEditingMood] = useState(false)
  const [notifySetup, setNotifySetup] = useState(false)
  const [loveMenu, setLoveMenu] = useState(false)
  const [push, setPush] = useState(pushState)
  const { fire, layer } = useFlutter()

  function sendHeart(e: React.MouseEvent) {
    fire(e.clientX, e.clientY)
    sendLove('heart')
  }

  async function sendLove(kind: LoveKind, text?: string) {
    navigator.vibrate?.(30)
    try {
      const r = await api.notify(kind, text)
      const name = nameOf(partner, names)
      showToast(r.sent ? t.notify.sent(name) : r.tooSoon ? t.notify.tooSoon : r.noDevice ? t.notify.partnerOff(name) : t.notify.failedCode(r.code))
    } catch (e) { showToast(`${t.notify.failed} (${e instanceof Error ? e.message : e})`) }
  }

  async function turnOn() {
    try {
      const state = await turnOnPush(api)
      setPush(state)
      if (state === 'on') showToast(t.notify.isOn)
    } catch { setNotifySetup(true) } // the sheet can retry and shows what went wrong
  }

  const today = todayCairo()
  const days = daysTogether(startDate, today)
  const years = anniversaryYears(startDate, today)
  const celebrate = isMilestone(days, startDate, today)

  const newestFromPartner = Object.values(data.Notes)
    .filter((n) => n.author === partner)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]

  const streak = noteStreak(Object.values(data.Notes), today)
  const allArrows = Object.values(data.Arrows)
  const arrows = arrowStreak(allArrows, today)

  const { summary } = useMoney(today.slice(0, 7))
  const budgetAlerts = alerts(summary)

  const nextDate = upcoming(Object.values(data.Dates), today)[0]
  const letters = Object.values(data.Letters).filter((l) => !l.deleted)
  const readyForMe = letters.filter((l) => l.author === partner && canOpen(l, today)).length
  const sealedForMe = letters.filter((l) => l.author === partner && !l.openedAt && !canOpen(l, today)).length
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString()
  const justOpened = letters.filter((l) => l.author === me && l.openedAt && l.openedAt > weekAgo)
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0]

  const standalone = window.matchMedia('(display-mode: standalone)').matches

  return (
    <div className="home">
      {celebrate && <Confetti storageKey={`confetti-${today}`} />}
      <h1>{t.home.hello(nameOf(me, names))}</h1>

      {push === 'off' && (
        <section className="card push-card">
          <p>{t.notify.ask(nameOf(partner, names))}</p>
          <button className="primary-button wide" onClick={turnOn}><Icon name="bell" />{t.notify.turnOn}</button>
        </section>
      )}

      <section className="card partner-card" onClick={onOpenCalendar}>
        <CupidStage mood={partnerMood?.mood} />
        <div>
          <p className="partner-mood">
            {partnerMood
              ? t.home.partnerMood(nameOf(partner, names), t.moods[partnerMood.mood])
              : t.home.partnerNoMood(nameOf(partner, names))}
          </p>
          {partnerMood?.note && <p className="muted">“{partnerMood.note}”</p>}
        </div>
      </section>

      <div className="heart-row">
        <button className="heart-button" onClick={sendHeart}><Icon name="heart" size={22} filled />{t.notify.heart}</button>
        <button className="heart-more" onClick={() => setLoveMenu(true)} aria-label={t.notify.moreTitle}><Icon name="plus" size={24} /></button>
      </div>

      <Streak streak={arrows} title={t.streak.arrows.title} hint={sharedStreakHint(arrows, me, nameOf(partner, names), t.streak.arrows)}
        extra={arrows.sentToday.size ? t.streak.arrowsToday(arrowsOn(allArrows, me, today), nameOf(partner, names), arrowsOn(allArrows, partner, today)) : undefined} />

      <div className="tiles">
        <section className="card">
          {days > 0 ? (
            <>
              <div className="big-number">{days.toLocaleString('en')}</div>
              <div className="muted small">{t.home.together}</div>
              {celebrate && (
                <div className="milestone">{years > 0 ? t.home.anniversary(years) : t.home.milestone(days.toLocaleString('en'))}</div>
              )}
            </>
          ) : (
            <p className="muted small">{t.home.noStartDate}</p>
          )}
        </section>
        <button className="card tile streak-tile" onClick={() => onOpenUs()}>
          <span className="streak-count">
            <span className="big-number">{streak.count}</span>
            <span className={streak.doneToday ? 'flame lit' : 'flame'}><Icon name="flame" size={26} /></span>
          </span>
          <span className="muted small">{streak.doneToday ? t.streak.notes.title : sharedStreakHint(streak, me, nameOf(partner, names))}</span>
        </button>
      </div>

      <section className="card">
        {myMood && !editingMood ? (
          <div className="my-mood">
            <MoodFace mood={myMood.mood} size={44} />
            <div className="grow">
              <div className="muted small">{t.home.yourMood}</div>
              <div className="strong">{t.moods[myMood.mood]}</div>
            </div>
            <button className="link-button" onClick={() => setEditingMood(true)}>{t.home.change}</button>
          </div>
        ) : (
          <>
            <h2 className="card-title">{t.home.moodQuestion}</h2>
            <MoodPicker current={myMood?.mood} onPick={(mood, note) => {
              save('Moods', { date: today, mood, note, user: me })
              setEditingMood(false)
            }} />
          </>
        )}
      </section>

      {(summary.budgeted > 0 || summary.spent > 0) && (
        <section className="card budget-glance" onClick={onOpenMoney}>
          <div className="muted small">{me === 'her' ? t.money.left : t.money.atAGlance(nameOf('her', names))}</div>
          <div className={summary.left >= 0 ? 'money-mid' : 'money-mid over'}>
            {summary.left >= 0 ? formatEGP(summary.left) : `${t.money.over} ${formatEGP(-summary.left)}`}
          </div>
          {me === 'faris' && <div className="muted small">{t.money.spent}: {formatEGP(summary.spent)} / {formatEGP(summary.budgeted)}</div>}
          {budgetAlerts.map((w) => (
            <div key={w.category.id} className={`alert ${w.level}`}>{t.money.alert(w.category.emoji, w.category.name, Math.round(w.pct * 100))}</div>
          ))}
        </section>
      )}

      {nextDate && (
        <>
          <h2 className="section-title">{t.dates.next}</h2>
          <CountdownCard c={nextDate} onOpen={() => onOpenUs('dates')} />
        </>
      )}

      {(readyForMe > 0 || sealedForMe > 0 || justOpened) && (
        <section className="card home-letters" onClick={() => onOpenUs('letters')}>
          {readyForMe > 0 && <div className="item-title">{t.letters.homeReady(readyForMe)}</div>}
          {sealedForMe > 0 && <div className="muted small">{t.letters.homeSealed(sealedForMe)}</div>}
          {justOpened && <div className="small">{t.letters.homeOpened(nameOf(partner, names), justOpened.title, timeAgo(justOpened.openedAt))}</div>}
        </section>
      )}

      <NowCard onOpenRead={onOpenRead} onOpenWatch={onOpenWatch} />

      <h2 className="section-title">{t.home.newestFrom(nameOf(partner, names))}</h2>
      {newestFromPartner
        ? <div onClick={() => onOpenUs()}><NoteCard note={newestFromPartner} compact /></div>
        : <p className="muted">{t.home.nothingYet(nameOf(partner, names))}</p>}

      <div className="menu-list">
        <button className="menu-row" onClick={onOpenCalendar}><Icon name="calendar" /><span className="grow">{t.home.moodCalendar}</span><Icon name="chevronRight" size={16} /></button>
        <button className="menu-row" onClick={() => setNotifySetup(true)}><Icon name="bell" /><span className="grow">{t.notify.setup}</span><Icon name="chevronRight" size={16} /></button>
        <button className="menu-row" onClick={onLogout}><Icon name="logout" /><span className="grow">{t.logout}</span></button>
      </div>
      {!standalone && <p className="muted small center">{t.home.installTip}</p>}
      {loveMenu && <LoveSheet onSend={sendLove} onClose={() => setLoveMenu(false)} />}
      {notifySetup && <NotifySheet onClose={() => { setNotifySetup(false); setPush(pushState()) }} />}
      {layer}

    </div>
  )
}
