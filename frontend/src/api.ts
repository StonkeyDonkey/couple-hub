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
      body: JSON.stringify({ action, token, v: 2, ...params }),
    })
  } catch {
    throw new ApiError('offline')
  }
  const body = await res.json().catch(() => ({ ok: false, error: 'bad_response' }))
  if (!body.ok) throw new ApiError(body.error || 'unknown', body.detail || '')
  // A new note, letter or opened letter comes back with a notification for this phone to send.
  if (body.data && typeof body.data === 'object' && body.data._push) {
    void sendPush(body.data._push, action === 'openLetter' ? 'letterOpened' : String(params.table || action), token)
    delete body.data._push
  }
  return body.data as T
}

/** A notification built by the server, ready for ntfy.sh. */
export type Push = { topic: string; title: string; message: string; tags: string[]; click: string }

/**
 * Sends a notification to ntfy.sh straight from this phone. ntfy.sh's free limits count per
 * internet address; this phone's address is ours alone, unlike Google's shared ones.
 * Tries twice. code is ntfy's HTTP status (0 = no answer).
 */
export async function sendPush(push: Push, what = 'push', token?: string): Promise<{ ok: boolean; code: number; detail: string }> {
  const started = Date.now()
  let code = 0, detail = '', tries = 0
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1500))
    tries++
    try {
      const res = await fetch('https://ntfy.sh/', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(push),
      })
      code = res.status
      if (res.ok) { detail = ''; break }
      detail = (await res.text().catch(() => '')).slice(0, 300)
      if (code >= 400 && code < 500 && code !== 429) break
    } catch (e) {
      code = 0
      detail = `${e instanceof Error ? `${e.name}: ${e.message}` : String(e)} after ${Date.now() - started} ms`
    }
  }
  const ok = code >= 200 && code < 300
  // Tell the server how it went (kept in the PushLog tab) so a failing phone can be looked into.
  if (token) {
    const app = window.matchMedia('(display-mode: standalone)').matches ? 'home screen' : 'browser'
    call('logPush', { what, ok, code, tries, ms: Date.now() - started, online: navigator.onLine, app, error: detail }, token).catch(() => {})
  }
  return { ok, code, detail }
}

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
    sync: (since: string) => call<SyncResult>('sync', { since }, token),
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
    notify: (kind: LoveKind = 'heart', text?: string) => call<{ tooSoon?: boolean; push?: Push }>('notify', { kind, text }, token),
    notifySettings: () => call<{ topic: string; server: string }>('notifySettings', {}, token),
    testNotify: () => call<{ push: Push }>('testNotify', {}, token),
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
