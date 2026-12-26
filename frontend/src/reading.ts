import type { Book, Episode, ReadingSession, ShowStatus } from './types'

/** Days between two YYYY-MM-DD dates. */
function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000)
}

export function progressPct(book: Pick<Book, 'currentPage' | 'totalPages'>): number {
  if (!book.totalPages) return 0
  return Math.min(100, Math.round((book.currentPage / book.totalPages) * 100))
}

export type BookStats = { minutes: number; sessions: number; avgMinutes: number; pagesPerDay: number | null }

/** Totals for one book. Pages per day counts from the first session (or start date) to today, or the finish date. */
export function bookStats(book: Book, sessions: ReadingSession[], today: string): BookStats {
  const mine = sessions.filter((s) => !s.deleted && s.bookId === book.id)
  const minutes = mine.reduce((n, s) => n + (s.minutes || 0), 0)
  const timed = mine.filter((s) => s.minutes > 0)
  const first = [book.startedAt, ...mine.map((s) => s.date)].filter(Boolean).sort()[0]
  const end = book.finishedAt || today
  const days = first ? Math.max(1, dayDiff(first, end) + 1) : 0
  return {
    minutes,
    sessions: mine.length,
    avgMinutes: timed.length ? Math.round(minutes / timed.length) : 0,
    pagesPerDay: days && book.currentPage ? Math.round((book.currentPage / days) * 10) / 10 : null,
  }
}

/** After logging, the book's page moves forward (never back) and a "want" book starts. */
export function afterSession(book: Book, toPage: number | null, today: string): Partial<Book> | null {
  const patch: Partial<Book> = {}
  if (toPage !== null && toPage > book.currentPage) patch.currentPage = book.totalPages ? Math.min(toPage, book.totalPages) : toPage
  if (book.shelf === 'want') { patch.shelf = 'reading'; if (!book.startedAt) patch.startedAt = today }
  return Object.keys(patch).length ? patch : null
}

// ---------- TV and movies ----------

/** The lists a movie or a series can be in; a new one starts in the first. */
export function statusesFor(movie: boolean): ShowStatus[] {
  return movie ? ['want', 'finished'] : ['watching', 'paused', 'finished', 'dropped']
}

export function liveEpisodes(episodes: Episode[], showId: string): Episode[] {
  return episodes.filter((e) => !e.deleted && e.showId === showId).sort((a, b) => a.season - b.season || a.number - b.number)
}

/** The first unwatched episode after the last watched one (skipping ones not aired yet). */
export function nextEpisode(eps: Episode[], today: string): Episode | null {
  let lastWatched = -1
  eps.forEach((e, i) => { if (e.watchedAt) lastWatched = i })
  for (let i = lastWatched + 1; i < eps.length; i++) {
    const e = eps[i]
    if (!e.watchedAt && (!e.airdate || e.airdate <= today)) return e
  }
  return null
}

export function seasons(eps: Episode[]): { season: number; episodes: Episode[]; watched: number }[] {
  const map = new Map<number, Episode[]>()
  for (const e of eps) map.set(e.season, [...(map.get(e.season) || []), e])
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([season, list]) => ({ season, episodes: list, watched: list.filter((e) => e.watchedAt).length }))
}
