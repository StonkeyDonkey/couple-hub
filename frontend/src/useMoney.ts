import { useMemo } from 'react'
import { useStore } from './store'
import { monthSummary } from './money'

/** Categories (sorted) and the budget summary for one month. */
export function useMoney(month: string) {
  const { data } = useStore()
  const categories = useMemo(() => Object.values(data.Categories).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)), [data.Categories])
  const summary = useMemo(() => monthSummary(month, categories, Object.values(data.Budgets), Object.values(data.Income), Object.values(data.Transactions)),
    [month, categories, data.Budgets, data.Income, data.Transactions])
  const transactions = useMemo(() => Object.values(data.Transactions)
    .filter((t) => !t.deleted && t.date.startsWith(month))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time) || b.createdAt.localeCompare(a.createdAt)), [data.Transactions, month])
  const income = useMemo(() => Object.values(data.Income).filter((i) => !i.deleted && i.month === month), [data.Income, month])
  const budgets = useMemo(() => Object.values(data.Budgets).filter((b) => !b.deleted && b.month === month), [data.Budgets, month])
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  return { categories, summary, transactions, income, budgets, byId }
}
