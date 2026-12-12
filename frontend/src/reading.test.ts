// Run: node frontend/src/reading.test.ts
import assert from 'node:assert'
import { afterSession, bookStats, nextEpisode, progressPct, readingStreak, seasons } from './reading.ts'
import type { Book, Episode, ReadingSession } from './types.ts'

let passed = 0
function check(name: string, fn: () => void) { fn(); passed++; console.log('ok  ' + name) }

const base = { createdAt: '', updatedAt: '', deleted: false }
const book = (o: Partial<Book> = {}): Book => ({ ...base, id: 'b', title: 'B', author: '', coverUrl: '', totalPages: 200, currentPage: 50, shelf: 'reading',
  startedAt: '2026-12-01', finishedAt: '', rating: null, reflection: '', reactions: {}, comments: [], ...o })
const ses = (date: string, minutes: number, o: Partial<ReadingSession> = {}): ReadingSession =>
  ({ ...base, id: date + minutes, bookId: 'b', date, minutes, fromPage: null, toPage: null, note: '', ...o })
const ep = (season: number, number: number, watchedAt = '', airdate = '2020-01-01'): Episode =>
  ({ ...base, id: `${season}x${number}`, showId: 's', season, number, title: '', airdate, watchedAt })

check('progress percent', () => {
  assert.strictEqual(progressPct({ currentPage: 50, totalPages: 200 }), 25)
  assert.strictEqual(progressPct({ currentPage: 50, totalPages: null }), 0)
  assert.strictEqual(progressPct({ currentPage: 300, totalPages: 200 }), 100)
})

check('streak counts days in a row up to today or yesterday', () => {
  const s = [ses('2026-12-12', 10), ses('2026-12-11', 5), ses('2026-12-10', 5), ses('2026-12-08', 5)]
  assert.strictEqual(readingStreak(s, '2026-12-12'), 3)
  assert.strictEqual(readingStreak(s, '2026-12-13'), 3) // not read yet today: still alive
  assert.strictEqual(readingStreak(s, '2026-12-14'), 0)
  assert.strictEqual(readingStreak([], '2026-12-14'), 0)
})

check('book stats', () => {
  const s = [ses('2026-12-01', 30), ses('2026-12-05', 20), ses('2026-12-06', 0, { toPage: 50 }), ses('2026-12-07', 99, { bookId: 'other' })]
  const st = bookStats(book(), s, '2026-12-10')
  assert.deepStrictEqual(st, { minutes: 50, sessions: 3, avgMinutes: 25, pagesPerDay: 5 })
  assert.strictEqual(bookStats(book({ currentPage: 0 }), [], '2026-12-10').pagesPerDay, null)
})

check('logging moves the page forward and starts a want-to-read book', () => {
  assert.deepStrictEqual(afterSession(book(), 80, '2026-12-12'), { currentPage: 80 })
  assert.strictEqual(afterSession(book(), 20, '2026-12-12'), null)
  assert.deepStrictEqual(afterSession(book({ totalPages: 60 }), 80, 'x'), { currentPage: 60 })
  assert.deepStrictEqual(afterSession(book({ shelf: 'want', startedAt: '' }), null, '2026-12-12'), { shelf: 'reading', startedAt: '2026-12-12' })
})

check('next episode and seasons', () => {
  const eps = [ep(1, 1, 'x'), ep(1, 2), ep(1, 3, 'x'), ep(2, 1), ep(2, 2, '', '2099-01-01')]
  assert.strictEqual(nextEpisode(eps, '2026-12-12')!.id, '2x1') // after the last watched one
  assert.strictEqual(nextEpisode([ep(1, 1)], '2026-12-12')!.id, '1x1')
  assert.strictEqual(nextEpisode([ep(1, 1, 'x'), ep(1, 2, '', '2099-01-01')], '2026-12-12'), null)
  assert.deepStrictEqual(seasons(eps).map((s) => [s.season, s.episodes.length, s.watched]), [[1, 3, 2], [2, 2, 0]])
})

console.log('\n' + passed + ' checks passed')
