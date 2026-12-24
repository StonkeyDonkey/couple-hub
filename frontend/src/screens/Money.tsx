import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { useMoney } from '../useMoney'
import { alerts, cashInWallet, formatEGP, lastKnownBalance, toSort, txTitle } from '../money'
import { formatDay, monthLabel, shiftMonth, todayCairo } from '../dates'
import { nameOf } from '../people'
import { t } from '../strings'
import type { Transaction } from '../types'
import Ring from '../components/Ring'
import ExpenseSheet from '../components/money/ExpenseSheet'
import IncomeSheet from '../components/money/IncomeSheet'
import BudgetSheet from '../components/money/BudgetSheet'
import CategoriesSheet from '../components/money/CategoriesSheet'
import SortInbox from '../components/money/SortInbox'
import WalletSheet from '../components/money/WalletSheet'
import PasteSheet from '../components/money/PasteSheet'
import BalanceSheet from '../components/money/BalanceSheet'
import RulesSheet from '../components/money/RulesSheet'
import UnparsedSheet from '../components/money/UnparsedSheet'
import Icon from '../components/Icon'

type Kind = 'all' | 'card' | 'transfer' | 'cash' | 'fees' | 'manual' | 'in'
const KIND_OF: Record<string, Kind> = {
  card_purchase: 'card', instapay_bill: 'card', instapay_out: 'transfer', instapay_in: 'in',
  atm: 'cash', cash: 'cash', fee: 'fees', manual: 'manual', untracked: 'manual',
}

type Open = { kind: 'expense'; tx: Transaction | null } | { kind: 'income' } | { kind: 'budget' } | { kind: 'categories' }
  | { kind: 'sort' } | { kind: 'wallet' } | { kind: 'paste' } | { kind: 'balance' } | { kind: 'rules' } | { kind: 'unparsed' } | null

export default function Money() {
  const { session, names, data, api, syncNow } = useStore()
  const canEdit = session.user === 'her'
  const thisMonth = todayCairo().slice(0, 7)
  const [month, setMonth] = useState(thisMonth)
  const [filter, setFilter] = useState('')
  const [kind, setKind] = useState<Kind>('all')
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
  const allTx = Object.values(data.Transactions)
  const sortCount = toSort(allTx).length
  const wallet = cashInWallet(allTx)
  const balance = lastKnownBalance(allTx)
  const unparsed = Object.values(data.Unparsed).filter((u) => !u.resolved).length
  const listed = transactions.filter((tx) => tx.kind !== 'balance' && (kind === 'all' || KIND_OF[tx.kind] === kind))
  const shown = filter ? listed.filter((tx) => (filter === '-' ? !byId.has(tx.categoryId) : tx.categoryId === filter)) : listed
  const linesWithActivity = summary.lines.filter((l) => l.limit > 0 || l.spent > 0)

  return (
    <div className="money">
      <h1>{canEdit ? t.money.title : t.money.herTitle(nameOf('her', names))}</h1>
      {!canEdit && <p className="muted small">{t.money.readOnly}</p>}

      <div className="month-nav">
        <button className="icon-button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label={t.calendar.prev}><Icon name="chevronLeft" size={22} /></button>
        <strong>{monthLabel(month)}</strong>
        <button className="icon-button" onClick={() => setMonth(shiftMonth(month, 1))} aria-label={t.calendar.next} disabled={month >= thisMonth}><Icon name="chevronRight" size={22} /></button>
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

      {sortCount > 0 && (
        <button className="card sort-banner" onClick={() => setOpen({ kind: 'sort' })}>
          <Icon name="inbox" /><strong className="grow">{t.sms.toSortCount(sortCount)}</strong><Icon name="chevronRight" size={18} />
        </button>
      )}

      <div className="money-tiles">
        <button className="card tile" onClick={() => setOpen({ kind: 'wallet' })}>
          <span className="muted tiny with-icon"><Icon name="cash" size={14} />{t.sms.wallet}</span><strong>{formatEGP(wallet)}</strong>
        </button>
        <button className="card tile" onClick={() => canEdit && setOpen({ kind: 'balance' })}>
          <span className="muted tiny with-icon"><Icon name="bank" size={14} />{t.sms.lastBalance}</span>
          <strong>{balance ? formatEGP(balance.balanceAfter!) : '—'}</strong>
          {balance && <span className="muted tiny">{formatDay(balance.date)}{canEdit ? ` · ${t.sms.checkBalance}` : ''}</span>}
        </button>
      </div>

      {!canEdit && unparsed > 0 && (
        <button className="card sort-banner warn" onClick={() => setOpen({ kind: 'unparsed' })}>
          <Icon name="alert" /><strong className="grow">{t.sms.unparsed(unparsed)}</strong><Icon name="chevronRight" size={18} />
        </button>
      )}

      {canEdit && (
        <div className="money-actions">
          <button className="primary-button" onClick={() => setOpen({ kind: 'expense', tx: null })}><Icon name="plus" size={18} />{t.money.addExpense}</button>
          <button className="secondary-button" onClick={() => setOpen({ kind: 'income' })}><Icon name="plus" size={18} />{t.money.addIncome}</button>
          <button className="secondary-button" onClick={() => setOpen({ kind: 'budget' })}><Icon name="target" />{t.money.setBudget}</button>
          <button className="secondary-button" onClick={() => setOpen({ kind: 'paste' })}><Icon name="clipboard" />{t.sms.paste}</button>
          <button className="secondary-button" onClick={() => setOpen({ kind: 'rules' })}><Icon name="sliders" />{t.sms.rules}</button>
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
            <Ring pct={1} level="warn"><Icon name="question" size={22} /></Ring>
            <span className="ring-name">{t.money.uncategorized}</span>
            <span className="muted tiny">{formatEGP(summary.uncategorized)}</span>
          </button>
        )}
      </div>

      <h2 className="section-title">{t.money.transactions}{filter && <button className="link-button" onClick={() => setFilter('')}>{t.money.allCategories}</button>}</h2>
      <div className="chips" role="tablist">
        {(['all', 'card', 'transfer', 'cash', 'fees', 'manual', 'in'] as Kind[]).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'chip active' : 'chip'} onClick={() => setKind(k)}>{t.sms.kinds[k]}</button>
        ))}
      </div>
      {shown.length === 0 ? <p className="muted">{t.money.noTransactions}</p> : (
        <ul className="tx-list">
          {shown.map((tx) => {
            const cat = byId.get(tx.categoryId)
            const hearts = Object.values(tx.reactions || {}).join('')
            return (
              <li key={tx.id}>
                <button className={tx.kind === 'atm' ? 'tx-row withdrawal' : 'tx-row'} onClick={() => setOpen(tx.needsReview ? { kind: 'sort' } : { kind: 'expense', tx })}>
                  <span className="cat-dot" style={{ background: cat?.color || '#eee' }} aria-hidden>{tx.direction === 'in' ? <Icon name="wallet" size={18} /> : cat?.emoji || <Icon name="question" size={18} />}</span>
                  <span className="grow tx-main">
                    <bdi className="tx-title">{tx.kind === 'atm' ? t.sms.kindLabel.atm : txTitle(tx) || cat?.name || t.money.uncategorized}</bdi>
                    <span className="muted tiny">
                      {formatDay(tx.date)}{tx.needsReview ? ` · ${t.sms.toSort}` : cat ? ` · ${cat.name}` : ''}
                      {tx.kind === 'cash' ? ` · ${t.sms.cash}` : ''}{hearts ? ` · ${hearts}` : ''}{tx.comments?.length ? ` · ${t.comments(tx.comments.length)}` : ''}
                    </span>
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
      {open?.kind === 'sort' && <SortInbox onClose={() => setOpen(null)} />}
      {open?.kind === 'wallet' && <WalletSheet onClose={() => setOpen(null)} />}
      {open?.kind === 'paste' && <PasteSheet onClose={() => setOpen(null)} />}
      {open?.kind === 'balance' && <BalanceSheet onClose={() => setOpen(null)} />}
      {open?.kind === 'rules' && <RulesSheet onClose={() => setOpen(null)} />}
      {open?.kind === 'unparsed' && <UnparsedSheet onClose={() => setOpen(null)} />}
    </div>
  )
}
