import { API_URL } from './config'
import type { Letter } from './types'

export type User = 'faris' | 'her'

export type LoveKind = 'heart' | 'hug' | 'kiss' | 'hold' | 'kissYou' | 'miss' | 'custom'
export type Names = { herName: string; herNickname: string; farisName: string }

export type Session = { token: string; user: User; names: Names }

export class ApiError extends Error {
  code: string
  detail: string
  constructor(code: string, detail = '') {
    super(code)
    this.code = code
    this.detail = detail
  }
}

const SESSION_KEY = 'ourhub.session'

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export function saveSession(s: Session | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
  else localStorage.removeItem(SESSION_KEY)
}

// Apps Script cannot answer a CORS preflight, so we send JSON as text/plain.
export async function call<T>(action: string, params: Record<string, unknown> = {}, token?: string): Promise<T> {
  if (!API_URL) throw new ApiError('not_configured')
  let res: Response
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token, ...params }),
    })
  } catch {
    throw new ApiError('offline')
  }
  const body = await res.json().catch(() => ({ ok: false, error: 'bad_response' }))
  if (!body.ok) throw new ApiError(body.error || 'unknown', body.detail || '')
  return body.data as T
}

/** How sending a notification went. code is Apple's answer (0 = none); noDevice = not turned on there yet. */
export type PushResult = { tooSoon?: boolean; sent?: boolean; code: number; noDevice?: boolean }

export const api = {
  names: () => call<Names>('names'),
  login: (user: User, pin: string) =>
    call<{ token: string; names: Names }>('login', { user, pin, deviceLabel: navigator.userAgent.slice(0, 80) }),
  me: (token: string) => call<{ user: User; names: Names }>('me', {}, token),
  logout: (token: string) => call<null>('logout', {}, token),
}

export type SyncResult = {
  now: string
  rows: Record<string, Record<string, unknown>[]>
  config: { names: Names; startDate: string }
}

/** Calls that need a logged-in token. */
export function authed(token: string) {
  return {
    sync: (since: string) => call<SyncResult>('sync', { since, arrows: true }, token),
    upsert: <T>(table: string, row: Partial<T>) => call<T>('upsert', { table, row }, token),
    remove: <T>(table: string, id: string) => call<T>('remove', { table, id }, token),
    react: <T>(table: string, id: string, emoji: string) => call<T>('react', { table, id, emoji }, token),
    comment: <T>(table: string, id: string, text: string) => call<T>('comment', { table, id, text }, token),
    uploadPhoto: (base64: string, mime: string) => call<{ photoId: string }>('uploadPhoto', { base64, mime }, token),
    photo: (photoId: string) => call<{ mime: string; base64: string }>('photo', { photoId }, token),
    copyBudgets: (month: string) => call<unknown[]>('copyBudgets', { month }, token),
    pasteSms: (text: string) => call<{ status: 'saved' | 'duplicate' | 'unparsed'; id?: string; needsReview?: boolean }>('pasteSms', { text }, token),
    review: (id: string, as: 'cash' | 'keepCash' | 'categorize', categoryId?: string, makeRule?: boolean) =>
      call<unknown[]>('review', { id, as, categoryId, makeRule }, token),
    splitCash: (transactionId: string, parts: { categoryId: string; amount: number; note?: string }[]) =>
      call<unknown[]>('splitCash', { transactionId, parts }, token),
    balanceCheck: (actualBalance: number) => call<unknown>('balanceCheck', { actualBalance }, token),
    searchBooks: (q: string) => call<BookHit[]>('searchBooks', { q }, token),
    searchShows: (q: string) => call<ShowHit[]>('searchShows', { q }, token),
    searchMovies: (q: string) => call<MovieHit[]>('searchMovies', { q }, token),
    notify: (kind: LoveKind = 'heart', text?: string) => call<PushResult>('notify', { kind, text }, token),
    notifySettings: () => call<{ key: string; partnerOn: boolean }>('notifySettings', {}, token),
    pushSubscribe: (sub: PushSubscriptionJSON, device: string) => call<null>('pushSubscribe', { sub, device }, token),
    pushUnsubscribe: (endpoint: string) => call<null>('pushUnsubscribe', { endpoint }, token),
    testNotify: () => call<PushResult>('testNotify', {}, token),
    openLetter: (id: string) => call<Letter>('openLetter', { id }, token),
    importShow: (tvmazeId: number) => call<{ showId: string; added: number }>('importShow', { tvmazeId }, token),
  }
}

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9))
  return Array.from(bytes, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[b % 62]).join('')
}

export type BookHit = { key: string; title: string; author: string; coverUrl: string; totalPages: number | null; year: number | null }
export type ShowHit = { tvmazeId: number; title: string; posterUrl: string; year: number | null; network: string }
export type MovieHit = { title: string; posterUrl: string; about: string }
