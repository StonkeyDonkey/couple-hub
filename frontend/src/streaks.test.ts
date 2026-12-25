// Run: node frontend/src/streaks.test.ts
import assert from 'node:assert'
import { arrowsOn, arrowStreak, isWeekend, noteStreak, readingStreak } from './streaks.ts'
import type { User } from './api.ts'
import type { Arrow, Note, ReadingSession } from './types.ts'

let passed = 0
function check(name: string, fn: () => void) { fn(); passed++; console.log('ok  ' + name) }

const read = (...days: string[]) => days.map((date) => ({ date, deleted: false }) as ReadingSession)
const notes = (author: User, ...times: string[]) => times.map((createdAt) => ({ author, createdAt, deleted: false }) as Note)

check('the weekend is Thursday, Friday and Saturday', () => {
  // 2026-12-20 is a Sunday
  assert.deepStrictEqual(['20', '21', '22', '23', '24', '25', '26'].filter((d) => isWeekend('2026-12-' + d)), ['24', '25', '26'])
})

check('reading streak: weekend days in a row, weekdays skipped', () => {
  const s = read('2026-12-17', '2026-12-18', '2026-12-19', '2026-12-24')
  assert.deepStrictEqual(readingStreak(s, '2026-12-24'), { count: 4, doneToday: true })
  assert.deepStrictEqual(readingStreak(s, '2026-12-25'), { count: 4, doneToday: false }) // Friday not read yet: still alive
  assert.strictEqual(readingStreak(s, '2026-12-26').count, 0) // Friday was missed
  assert.strictEqual(readingStreak(s.slice(0, 3), '2026-12-23').count, 3) // no reading Sunday to Wednesday is fine
  assert.strictEqual(readingStreak(read('2026-12-19', '2026-12-21'), '2026-12-21').count, 1) // a weekday adds nothing
  assert.strictEqual(readingStreak([], '2026-12-24').count, 0)
})

check('note streak: only days when both sent one, in Cairo time', () => {
  // 23:30 UTC on the 22nd is already the 23rd in Cairo.
  const both = [...notes('faris', '2026-12-24T09:00:00+02:00', '2026-12-22T23:30:00Z', '2026-12-22T10:00:00Z', '2026-12-21T10:00:00Z', '2026-12-20T10:00:00Z'),
    ...notes('her', '2026-12-24T10:00:00Z', '2026-12-23T08:00:00Z', '2026-12-22T08:00:00Z', '2026-12-20T08:00:00Z')]
  const s = noteStreak(both, '2026-12-24')
  assert.deepStrictEqual([s.count, s.doneToday], [3, true]) // the 21st was only one of them
  const tomorrow = noteStreak(both, '2026-12-25')
  assert.deepStrictEqual([tomorrow.count, tomorrow.doneToday, tomorrow.sentToday.size], [3, false, 0])
  assert.strictEqual(noteStreak(both, '2026-12-26').count, 0)
  const waiting = noteStreak([...both, ...notes('her', '2026-12-25T08:00:00Z')], '2026-12-25')
  assert.deepStrictEqual([waiting.count, waiting.doneToday, [...waiting.sentToday]], [3, false, ['her']])
  assert.strictEqual(noteStreak(notes('faris', '2026-12-24T09:00:00Z', '2026-12-23T09:00:00Z'), '2026-12-24').count, 0) // one person alone
  assert.strictEqual(noteStreak(both.map((n) => ({ ...n, deleted: n.author === 'her' })), '2026-12-24').count, 0)
})

check('arrow streak: only days when both shot, however many', () => {
  const arrows = (user: User, ...days: string[]) => days.map((date) => ({ user, date, count: 5, deleted: false }) as Arrow)
  const both = [...arrows('faris', '2026-12-23', '2026-12-24', '2026-12-25'), ...arrows('her', '2026-12-22', '2026-12-24', '2026-12-25')]
  assert.strictEqual(arrowStreak(both, '2026-12-25').count, 2) // the 23rd was only one of them
  const waiting = arrowStreak([...both, ...arrows('faris', '2026-12-26')], '2026-12-26')
  assert.deepStrictEqual([waiting.count, waiting.doneToday, [...waiting.sentToday]], [2, false, ['faris']])
  assert.strictEqual(arrowStreak(both, '2026-12-27').count, 0) // a day missed
  assert.deepStrictEqual([arrowsOn(both, 'her', '2026-12-25'), arrowsOn(both, 'her', '2026-12-26')], [5, 0])
})

console.log('\n' + passed + ' checks passed')
