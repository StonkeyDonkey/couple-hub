// Run with: node frontend/src/dates.test.ts (Node 22+ runs TypeScript directly)
import assert from 'node:assert'
import { daysUntil, nextOccurrence, upcoming, yearsOn } from './dates.ts'

let passed = 0
function check(name: string, fn: () => void) { fn(); passed++; console.log('ok  ' + name) }

check('one-off dates: today counts, past ones disappear', () => {
  assert.strictEqual(nextOccurrence('2026-12-20', false, '2026-12-12'), '2026-12-20')
  assert.strictEqual(nextOccurrence('2026-12-12', false, '2026-12-12'), '2026-12-12')
  assert.strictEqual(nextOccurrence('2026-12-01', false, '2026-12-12'), '')
})

check('yearly dates roll to this year or next', () => {
  assert.strictEqual(nextOccurrence('2021-12-25', true, '2026-12-12'), '2026-12-25')
  assert.strictEqual(nextOccurrence('2021-03-04', true, '2026-12-12'), '2027-03-04')
  assert.strictEqual(nextOccurrence('2021-12-12', true, '2026-12-12'), '2026-12-12')
  assert.strictEqual(nextOccurrence('2024-02-29', true, '2026-12-12'), '2027-02-28')
  assert.strictEqual(nextOccurrence('2024-02-29', true, '2027-12-12'), '2028-02-29')
  assert.strictEqual(yearsOn('2021-03-04', '2027-03-04'), 6)
})

check('days until, across the new year', () => {
  assert.strictEqual(daysUntil('2027-01-01', '2026-12-31'), 1)
  assert.strictEqual(daysUntil('2026-12-12', '2026-12-12'), 0)
})

check('upcoming: soonest first, deleted and past left out', () => {
  const rows = [
    { id: 'a', date: '2027-02-01', repeatsYearly: false },
    { id: 'b', date: '2020-12-15', repeatsYearly: true },
    { id: 'c', date: '2026-01-01', repeatsYearly: false },
    { id: 'd', date: '2026-12-13', repeatsYearly: false, deleted: true },
  ]
  assert.deepStrictEqual(upcoming(rows, '2026-12-12').map((c) => [c.item.id, c.days]), [['b', 3], ['a', 51]])
})

console.log(`\n${passed} checks passed`)
