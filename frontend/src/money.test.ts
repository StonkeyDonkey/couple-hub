// Run with: node frontend/src/money.test.ts (part of npm test)
import assert from 'node:assert'
import { alerts, cashInWallet, formatEGP, isExpense, lastKnownBalance, levelFor, monthSummary, openWithdrawals, parseAmount, toSort } from './money.ts'
import type { Budget, Category, Income, Transaction } from './types.ts'

let passed = 0
function check(name: string, fn: () => void) { fn(); passed++; console.log('ok  ' + name) }

const base = { createdAt: '', updatedAt: '', deleted: false }
const cat = (id: string, name: string, extra: Partial<Category> = {}): Category =>
  ({ ...base, id, name, emoji: '', color: '#fff', sortOrder: 0, system: false, archived: false, ...extra })
const tx = (id: string, amount: number, categoryId: string, date = '2026-12-05', extra: Partial<Transaction> = {}) =>
  ({ ...base, id, amount, categoryId, date, direction: 'out', kind: 'manual', source: 'manual', ...extra }) as Transaction
const budget = (categoryId: string, limit: number, month = '2026-12'): Budget => ({ ...base, id: categoryId + month, month, categoryId, limit })
const income = (amount: number, month = '2026-12'): Income => ({ ...base, id: 'i' + amount, month, amount, source: 'Salary', note: '', transactionId: '' })

check('formatEGP', () => {
  assert.strictEqual(formatEGP(1250.5), '1,250.50 EGP')
  assert.strictEqual(formatEGP(1250), '1,250 EGP')
  assert.strictEqual(formatEGP(0.1 + 0.2), '0.30 EGP')
  assert.strictEqual(formatEGP(-40), '-40 EGP')
})

check('parseAmount accepts Arabic digits and separators', () => {
  assert.strictEqual(parseAmount('120.5'), 120.5)
  assert.strictEqual(parseAmount('١٢٠٫٥'), 120.5)
  assert.strictEqual(parseAmount('85,25'), 85.25)
  assert.ok(Number.isNaN(parseAmount('')))
  assert.ok(Number.isNaN(parseAmount('12.345')))
  assert.ok(Number.isNaN(parseAmount('abc')))
})

check('levels: green, amber at 80 %, red at 100 %', () => {
  assert.strictEqual(levelFor(79, 100), 'ok')
  assert.strictEqual(levelFor(80, 100), 'warn')
  assert.strictEqual(levelFor(100, 100), 'over')
  assert.strictEqual(levelFor(5, 0), 'over')
  assert.strictEqual(levelFor(0, 0), 'ok')
})

check('cash withdrawals and money in are not expenses', () => {
  assert.ok(isExpense(tx('a', 10, 'c')))
  assert.ok(!isExpense(tx('b', 10, 'c', '2026-12-01', { kind: 'atm' })))
  assert.ok(!isExpense(tx('c', 10, 'c', '2026-12-01', { direction: 'in' })))
  assert.ok(!isExpense(tx('d', 10, 'c', '2026-12-01', { deleted: true })))
})

check('month summary: income, budgeted, to assign, spent, left', () => {
  const cats = [cat('food', 'Food', { sortOrder: 1 }), cat('gifts', 'Gifts', { sortOrder: 2 }), cat('old', 'Old', { archived: true })]
  const s = monthSummary('2026-12', cats,
    [budget('food', 1000), budget('gifts', 500), budget('food', 9999, '2026-11')],
    [income(6000), income(1000), income(50, '2026-11')],
    [tx('1', 850.25, 'food'), tx('2', 100, 'gifts'), tx('3', 40, 'gone'), tx('4', 70, 'food', '2026-11-30'), tx('5', 1000, 'food', '2026-12-02', { kind: 'atm' })])
  assert.strictEqual(s.income, 7000)
  assert.strictEqual(s.budgeted, 1500)
  assert.strictEqual(s.toAssign, 5500)
  assert.strictEqual(s.spent, 990.25)
  assert.strictEqual(s.left, 509.75)
  assert.strictEqual(s.uncategorized, 40)
  assert.deepStrictEqual(s.lines.map((l) => l.category.id), ['food', 'gifts']) // archived & unused hidden
  const food = s.lines[0]
  assert.strictEqual(food.left, 149.75)
  assert.strictEqual(food.level, 'warn')
  assert.deepStrictEqual(alerts(s).map((l) => l.category.id), ['food'])
})

check('archived category still shows while it has spending', () => {
  const s = monthSummary('2026-12', [cat('old', 'Old', { archived: true })], [], [], [tx('1', 5, 'old')])
  assert.strictEqual(s.lines.length, 1)
  assert.strictEqual(s.lines[0].level, 'over')
})

check('cash wallet: withdrawals minus cash spending', () => {
  const txs = [
    tx('w1', 1000, 'cash', '2026-12-01', { kind: 'atm' }),
    tx('w2', 500, 'cash', '2026-12-03', { kind: 'atm' }),
    tx('s1', 300, 'food', '2026-12-02', { kind: 'cash', parentId: 'w1' }),
    tx('m1', 50, 'food', '2026-12-04', { kind: 'cash' }),
    tx('x', 999, 'food', '2026-12-04', { kind: 'atm', deleted: true }),
  ]
  assert.strictEqual(cashInWallet(txs), 1150)
  assert.deepStrictEqual(openWithdrawals(txs).map((w) => [w.tx.id, w.remaining]), [['w2', 500], ['w1', 700]])
  // splits are spending, the withdrawal itself is not
  const s = monthSummary('2026-12', [cat('food', 'Food')], [], [], txs)
  assert.strictEqual(s.spent, 350)
})

check('no alert for a category without a limit', () => {
  const s = monthSummary('2026-12', [cat('fees', 'Bank fees')], [], [], [tx('f', 5, 'fees', '2026-12-07', { kind: 'fee' })])
  assert.strictEqual(s.spent, 5)
  assert.deepStrictEqual(alerts(s), [])
})

check('last known balance and the To sort list', () => {
  const txs = [
    tx('a', 10, 'c', '2026-12-01', { balanceAfter: 900, time: '10:00' }),
    tx('b', 10, 'c', '2026-12-02', { balanceAfter: 880, time: '09:00', needsReview: true }),
    tx('c', 10, 'c', '2026-12-03', { balanceAfter: null, time: '09:00', needsReview: true }),
  ]
  assert.strictEqual(lastKnownBalance(txs)!.id, 'b')
  assert.deepStrictEqual(toSort(txs).map((t) => t.id), ['c', 'b'])
})

console.log('\n' + passed + ' checks passed')
