import { useState } from 'react'
import { useStore } from '../store'
import { t } from '../strings'
import { anniversaryYears, daysTogether, isMilestone, todayCairo } from '../dates'
import { nameOf, partnerOf, useTodayMood } from '../people'
import Avatar from '../components/Avatar'
import MoodPicker from '../components/MoodPicker'
import { Confetti } from '../components/Burst'
import NoteCard from '../components/NoteCard'
import { useMoney } from '../useMoney'
import { alerts, formatEGP } from '../money'
import NowCard from '../components/NowCard'

export default function Home({ onOpenCalendar, onOpenUs, onOpenMoney, onOpenRead, onOpenWatch, onLogout }: {
  onOpenCalendar: () => void; onOpenUs: () => void; onOpenMoney: () => void; onOpenRead: () => void; onOpenWatch: () => void; onLogout: () => void
}) {
  const { session, data, names, startDate, save } = useStore()
  const me = session.user
  const partner = partnerOf(me)
  const myMood = useTodayMood(me)
  const partnerMood = useTodayMood(partner)
  const [editingMood, setEditingMood] = useState(false)

  const today = todayCairo()
  const days = daysTogether(startDate, today)
  const years = anniversaryYears(startDate, today)
  const celebrate = isMilestone(days, startDate, today)

  const newestFromPartner = Object.values(data.Notes)
    .filter((n) => n.author === partner)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]

  const { summary } = useMoney(today.slice(0, 7))
  const budgetAlerts = alerts(summary)

  const standalone = window.matchMedia('(display-mode: standalone)').matches

  return (
    <div className="home">
      {celebrate && <Confetti storageKey={`confetti-${today}`} />}
      <h1>{t.home.hello(nameOf(me, names))}</h1>

      <section className="card partner-card" onClick={onOpenCalendar}>
        <Avatar user={partner} mood={partnerMood?.mood} size={110} label={nameOf(partner, names)} />
        <div>
          <p className="partner-mood">
            {partnerMood
              ? t.home.partnerMood(nameOf(partner, names), t.moods[partnerMood.mood])
              : t.home.partnerNoMood(nameOf(partner, names))}
          </p>
          {partnerMood?.note && <p className="muted">“{partnerMood.note}”</p>}
        </div>
      </section>

      <section className="card days-card">
        {days > 0 ? (
          <>
            <div className="days-number">{t.home.day(days.toLocaleString('en'))}</div>
            <div className="muted">{t.home.together}</div>
            {celebrate && (
              <div className="milestone">{years > 0 ? t.home.anniversary(years) : t.home.milestone(days.toLocaleString('en'))}</div>
            )}
          </>
        ) : (
          <p className="muted">{t.home.noStartDate}</p>
        )}
      </section>

      <section className="card">
        {myMood && !editingMood ? (
          <div className="my-mood">
            <span className="mood-emoji big" aria-hidden>{t.moodEmoji[myMood.mood]}</span>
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

      <NowCard onOpenRead={onOpenRead} onOpenWatch={onOpenWatch} />

      <h2 className="section-title">{t.home.newestFrom(nameOf(partner, names))}</h2>
      {newestFromPartner
        ? <div onClick={onOpenUs}><NoteCard note={newestFromPartner} compact /></div>
        : <p className="muted">{t.home.nothingYet(nameOf(partner, names))}</p>}

      <button className="secondary-button wide" onClick={onOpenCalendar}>📅 {t.home.moodCalendar}</button>
      {!standalone && <p className="muted small center">{t.home.installTip}</p>}
      <div className="center"><button className="link-button" onClick={onLogout}>{t.logout}</button></div>

    </div>
  )
}
