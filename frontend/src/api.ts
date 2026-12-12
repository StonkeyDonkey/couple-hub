import { API_URL } from './config'

export type User = 'faris' | 'her'

export type Names = { herName: string; herNickname: string; farisName: string }

export type Session = { token: string; user: User; names: Names }

export class ApiError extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.code = code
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
  if (!body.ok) throw new ApiError(body.error || 'unknown')
  return body.data as T
}

export const api = {
  names: () => call<Names>('names'),
  login: (user: User, pin: string) =>
    call<{ token: string; names: Names }>('login', { user, pin, deviceLabel: navigator.userAgent.slice(0, 80) }),
  me: (token: string) => call<{ user: User; names: Names }>('me', {}, token),
  logout: (token: string) => call<null>('logout', {}, token),
}
