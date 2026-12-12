// Budget maths (envelope budgeting, SPEC §4.6). Plain functions: tested by money.test.ts.
// Type-only imports so Node can run this file directly for the tests.
import type { Budget, Category, Income, Transaction } from './types.ts'

/** 1250.5 -> "1,250.50 EGP"; whole numbers drop the decimals: "1,250 EGP". */
export function formatEGP(n: number): string {
  const whole = Math.round(n * 100) % 100 === 0
  return `${n.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })} EGP`
}

/** Reads what she typed: accepts Arabic digits, "٫" or "," as the decimal point. NaN if empty/invalid. */
export function parseAmount(text: string): number {
  const ascii = text.trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٫,]/g, '.')
  if (!/^\d+(\.\d{0,2})?$/.test(ascii)) return NaN
  return Number(ascii)
}

/** Money that left her pocket. Cash withdrawals only move money into her cash wallet. */
export function isExpense(tx: Transaction): boolean {
  return !tx.deleted && tx.direction === 'out' && tx.kind !== 'atm'
}

export type Level = 'ok' | 'warn' | 'over'

/** Green below 80 %, amber from 80 %, red at 100 % or more. */
export function levelFor(spent: number, limit: number): Level {
  if (limit <= 0) return spent > 0 ? 'over' : 'ok'
  const pct = spent / limit
  return pct >= 1 ? 'over' : pct >= 0.8 ? 'warn' : 'ok'
}

export type CategoryLine = { category: Category; limit: number; spent: number; left: number; pct: number; level: Level }

export type MonthSummary = {
  income: number
  budgeted: number
  toAssign: number
  spent: number
  left: number
  lines: CategoryLine[]
  uncategorized: number
}

const round2 = (n: number) => Math.round(n * 100) / 100

export function monthSummary(month: string, categories: Category[], budgets: Budget[], income: Income[], txs: Transaction[]): MonthSummary {
  const monthTx = txs.filter((t) => isExpense(t) && t.date.startsWith(month))
  const limits = new Map<string, number>()
  for (const b of budgets) if (!b.deleted && b.month === month) limits.set(b.categoryId, b.limit)
  const spentBy = new Map<string, number>()
  for (const t of monthTx) spentBy.set(t.categoryId, (spentBy.get(t.categoryId) || 0) + t.amount)

  const known = new Set(categories.map((c) => c.id))
  // Archived categories still show if they have a limit or spending this month.
  const lines = categories
    .filter((c) => !c.deleted && (!c.archived || limits.has(c.id) || spentBy.has(c.id)))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((category) => {
      const limit = limits.get(category.id) || 0
      const spent = round2(spentBy.get(category.id) || 0)
      return { category, limit, spent, left: round2(limit - spent), pct: limit > 0 ? spent / limit : spent > 0 ? 1 : 0, level: levelFor(spent, limit) }
    })

  const totalIncome = round2(income.filter((i) => !i.deleted && i.month === month).reduce((s, i) => s + i.amount, 0))
  const budgeted = round2([...limits.values()].reduce((s, n) => s + n, 0))
  const spent = round2(monthTx.reduce((s, t) => s + t.amount, 0))
  const uncategorized = round2(monthTx.filter((t) => !known.has(t.categoryId)).reduce((s, t) => s + t.amount, 0))
  return { income: totalIncome, budgeted, toAssign: round2(totalIncome - budgeted), spent, left: round2(budgeted - spent), lines, uncategorized }
}

/** Categories at 80 % or more of their limit: shown as alerts on Faris's screens. */
export function alerts(summary: MonthSummary): CategoryLine[] {
  return summary.lines.filter((l) => l.level !== 'ok' && (l.limit > 0 || l.spent > 0))
}
