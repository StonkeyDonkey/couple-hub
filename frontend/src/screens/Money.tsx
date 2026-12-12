import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { useMoney } from '../useMoney'
import { alerts, formatEGP } from '../money'
import { formatDay, monthLabel, shiftMonth, todayCairo } from '../dates'
import { nameOf } from '../people'
import { t } from '../strings'
import type { Transaction } from '../types'
import Ring from '../components/Ring'
import ExpenseSheet from '../components/money/ExpenseSheet'
import IncomeSheet from '../components/money/IncomeSheet'
import BudgetSheet from '../components/money/BudgetSheet'
import CategoriesSheet from '../components/money/CategoriesSheet'

type Open = { kind: 'expense'; tx: Transaction | null } | { kind: 'income' } | { kind: 'budget' } | { kind: 'categories' } | null

export default function Money() {
  const { session, names, data, api, syncNow } = useStore()
  const canEdit = session.user === 'her'
  const thisMonth = todayCairo().slice(0, 7)
  const [month, setMonth] = useState(thisMonth)
  const [filter, setFilter] = useState('')
  const [open, setOpen] = useState<Open>(null)
  const { summary, transactions, budgets, byId } = useMoney(month)
  const copied = useRef(new Set<string>())

  // "New month copies last month's limits": done once, the first time she opens a new month.
  useEffect(() => {
    if (!canEdit || month < thisMonth || budgets.length > 0 || copied.current.has(month)) return
    const hasEarlier = Object.values(data.Budgets).some((b) => !b.deleted && b.month < month)
    if (!hasEarlier) return
    copied.current.add(month)
    api.copyBudgets(month).then(() => syncNow()).catch(() => {})
  }, [canEdit, month, thisMonth, budgets.length, data.Budgets, api, syncNow])

  const warnings = alerts(summary)
  const shown = filter ? transactions.filter((tx) => (filter === '-' ? !byId.has(tx.categoryId) : tx.categoryId === filter)) : transactions
  const linesWithActivity = summary.lines.filter((l) => l.limit > 0 || l.spent > 0)

  return (
    <div className="money">
      <h1>{canEdit ? t.money.title : t.money.herTitle(nameOf('her', names))}</h1>
      {!canEdit && <p className="muted small">{t.money.readOnly}</p>}

      <div className="month-nav">
        <button className="icon-button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label={t.calendar.prev}>‹</button>
        <strong>{monthLabel(month)}</strong>
        <button className="icon-button" onClick={() => setMonth(shiftMonth(month, 1))} aria-label={t.calendar.next} disabled={month >= thisMonth}>›</button>
      </div>

      <section className="card money-summary">
        <div className="muted small">{summary.left >= 0 ? t.money.left : t.money.over}</div>
        <div className={summary.left >= 0 ? 'money-big' : 'money-big over'}>{formatEGP(Math.abs(summary.left))}</div>
        <div className="money-stats">
          <button className="stat" onClick={() => setOpen({ kind: 'income' })}>
            <span className="muted small">{t.money.income}</span><strong>{formatEGP(summary.income)}</strong>
          </button>
          <div className="stat"><span className="muted small">{t.money.budgeted}</span><strong>{formatEGP(summary.budgeted)}</strong></div>
          <div className="stat"><span className="muted small">{t.money.spent}</span><strong>{formatEGP(summary.spent)}</strong></div>
          <div className={summary.toAssign < 0 ? 'stat over' : 'stat'}>
            <span className="muted small">{summary.toAssign < 0 ? t.money.overAssigned : t.money.toAssign}</span>
            <strong>{formatEGP(Math.abs(summary.toAssign))}</strong>
          </div>
        </div>
      </section>

      {warnings.length > 0 && (
        <section className="alerts">
          {warnings.map((w) => (
            <div key={w.category.id} className={`alert ${w.level}`}>{t.money.alert(w.category.emoji, w.category.name, Math.round(w.pct * 100))}</div>
          ))}
        </section>
      )}

      {canEdit && (
        <div className="money-actions">
          <button className="primary-button" onClick={() => setOpen({ kind: 'expense', tx: null })}>＋ {t.money.addExpense}</button>
          <button className="secondary-button" onClick={() => setOpen({ kind: 'income' })}>＋ {t.money.addIncome}</button>
          <button className="secondary-button" onClick={() => setOpen({ kind: 'budget' })}>🎯 {t.money.setBudget}</button>
        </div>
      )}

      <h2 className="section-title">{t.money.categories}</h2>
      {budgets.length === 0 && canEdit && <p className="muted small">{t.money.noBudgetYet}</p>}
      <div className="rings">
        {linesWithActivity.map((l) => (
          <button key={l.category.id} className={filter === l.category.id ? 'ring-card active' : 'ring-card'}
            onClick={() => setFilter(filter === l.category.id ? '' : l.category.id)}>
            <Ring pct={l.pct} level={l.level}><span aria-hidden>{l.category.emoji}</span></Ring>
            <span className="ring-name">{l.category.name}</span>
            <span className={`ring-left ${l.level}`}>
              {l.limit === 0 ? t.money.noLimit : l.left >= 0 ? t.money.leftShort(formatEGP(l.left)) : t.money.overShort(formatEGP(-l.left))}
            </span>
            <span className="muted tiny">{t.money.ofLimit(formatEGP(l.spent), formatEGP(l.limit))}</span>
          </button>
        ))}
        {summary.uncategorized > 0 && (
          <button className={filter === '-' ? 'ring-card active' : 'ring-card'} onClick={() => setFilter(filter === '-' ? '' : '-')}>
            <Ring pct={1} level="warn"><span aria-hidden>❔</span></Ring>
            <span className="ring-name">{t.money.uncategorized}</span>
            <span className="muted tiny">{formatEGP(summary.uncategorized)}</span>
          </button>
        )}
      </div>

      <h2 className="section-title">{t.money.transactions}{filter && <button className="link-button" onClick={() => setFilter('')}>{t.money.allCategories}</button>}</h2>
      {shown.length === 0 ? <p className="muted">{t.money.noTransactions}</p> : (
        <ul className="tx-list">
          {shown.map((tx) => {
            const cat = byId.get(tx.categoryId)
            const hearts = Object.values(tx.reactions || {}).join('')
            return (
              <li key={tx.id}>
                <button className="tx-row" onClick={() => setOpen({ kind: 'expense', tx })}>
                  <span className="cat-dot" style={{ background: cat?.color || '#eee' }} aria-hidden>{cat?.emoji || '❔'}</span>
                  <span className="grow tx-main">
                    <span className="tx-title">{tx.merchant || tx.note || cat?.name || t.money.uncategorized}</span>
                    <span className="muted tiny">{formatDay(tx.date)}{cat ? ` · ${cat.name}` : ''}{hearts ? ` · ${hearts}` : ''}{tx.comments?.length ? ` · 💬 ${tx.comments.length}` : ''}</span>
                  </span>
                  <span className={tx.direction === 'in' ? 'tx-amt in' : 'tx-amt'}>{tx.direction === 'in' ? '+' : '−'}{formatEGP(tx.amount)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {open?.kind === 'expense' && <ExpenseSheet tx={open.tx} onClose={() => setOpen(null)} />}
      {open?.kind === 'income' && <IncomeSheet month={month} onClose={() => setOpen(null)} />}
      {open?.kind === 'budget' && <BudgetSheet month={month} onClose={() => setOpen(null)} onManageCategories={() => setOpen({ kind: 'categories' })} />}
      {open?.kind === 'categories' && <CategoriesSheet onClose={() => setOpen(null)} />}
    </div>
  )
}
