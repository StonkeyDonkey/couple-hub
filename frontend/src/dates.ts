// Every date in the app is a Cairo calendar date, written YYYY-MM-DD.
const TZ = 'Africa/Cairo'

export function todayCairo(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

function toUtcDay(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86400000
}

/** Day 1 is the start date itself. Returns 0 if not set or in the future. */
export function daysTogether(startDate: string, today = todayCairo()): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return 0
  const n = toUtcDay(today) - toUtcDay(startDate) + 1
  return n > 0 ? n : 0
}

/** Years on today's anniversary (0 if today isn't one). */
export function anniversaryYears(startDate: string, today = todayCairo()): number {
  if (!startDate || startDate.slice(5) !== today.slice(5)) return 0
  return Number(today.slice(0, 4)) - Number(startDate.slice(0, 4))
}

export function isMilestone(days: number, startDate: string, today = todayCairo()): boolean {
  return (days > 0 && days % 100 === 0) || anniversaryYears(startDate, today) > 0
}

export function formatDay(ymd: string): string {
  if (!ymd) return ''
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** "5 min ago", "yesterday", or a date, for an ISO timestamp. */
export function timeAgo(iso: string, now = Date.now()): string {
  const t = Date.parse(iso)
  if (!t) return ''
  const mins = Math.round((now - t) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h ago`
  const days = toUtcDay(todayCairo(new Date(now))) - toUtcDay(todayCairo(new Date(t)))
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  return formatDay(todayCairo(new Date(t)))
}

export function monthDays(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number)
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Array.from({ length: count }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)
}

/** 0 = Saturday ... 6 = Friday (Egyptian week starts on Saturday). */
export function weekdayIndex(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 1) % 7
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}
