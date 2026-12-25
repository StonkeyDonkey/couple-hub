// Holds a local copy of the synced tables (saved in IndexedDB), polls the server
// every 30 s while the app is open, and applies changes on screen immediately.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, authed, newId, type Names, type Session } from './api'
import { idbGet, idbSet } from './db'
import { createQueue } from './queue'
import { REACTIONS, type Base, type Comment, type TableName, type Tables } from './types'
import { t } from './strings'

type Data = { [K in TableName]: Record<string, Tables[K]> }
type Saved = { since: string; data: Data; startDate: string; names: Names | null }

const EMPTY: Data = {
  Notes: {}, Moods: {}, Arrows: {}, Dates: {}, Letters: {}, Todos: {}, Categories: {}, Budgets: {}, Income: {}, Transactions: {},
  Rules: {}, BalanceChecks: {}, Unparsed: {},
  Books: {}, ReadingSessions: {}, BookNotes: {}, Shows: {}, Episodes: {}, Reflections: {},
}
const POLL_MS = 30_000

type Store = {
  session: Session
  data: Data
  names: Names
  startDate: string
  loaded: boolean
  toast: string
  api: ReturnType<typeof authed>
  syncNow: () => Promise<void>
  save: <K extends TableName>(table: K, row: Partial<Tables[K]>) => Promise<Tables[K] | null>
  remove: (table: TableName, id: string) => Promise<void>
  react: (table: TableName, id: string, emoji: string) => Promise<void>
  comment: (table: TableName, id: string, text: string) => Promise<void>
  showToast: (msg: string) => void
  openLetter: (id: string) => Promise<boolean>
}

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}

export function StoreProvider({ session, onUnauthorized, children }: { session: Session; onUnauthorized: () => void; children: ReactNode }) {
  const api = useMemo(() => authed(session.token), [session.token])
  const [data, setData] = useState<Data>(EMPTY)
  const [names, setNames] = useState<Names>(session.names)
  const [startDate, setStartDate] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [toast, setToast] = useState('')
  const toastTimer = useRef(0)
  const since = useRef('')
  const dataRef = useRef<Data>(EMPTY)
  const syncing = useRef(false)
  const fullDone = useRef(false)
  // Rows with a change on its way to the server ("Books:abc" -> how many changes so far).
  const latest = useRef(new Map<string, number>())

  const persist = useCallback((next: Data, extra?: Partial<Saved>) => {
    dataRef.current = next
    setData(next)
    idbGet<Saved>('kv', 'state').then((old) => idbSet('kv', 'state', {
      since: since.current, startDate: old?.startDate || '', names: old?.names || null, ...extra, data: next,
    }))
  }, [])

  // The last copy of each row the server confirmed ("Books:abc" -> row, or null when deleted).
  // When a change fails, the row goes back to this, never to an unsaved version on the phone.
  const serverCopy = useRef(new Map<string, Base | null>())
  const remember = (table: TableName, r: Base) => serverCopy.current.set(table + ':' + r.id, r.deleted ? null : r)

  const putRows = useCallback((table: TableName, rows: Base[]) => {
    const cur = dataRef.current
    const tableRows = { ...cur[table] } as Record<string, Base>
    for (const r of rows) {
      if (r.deleted) delete tableRows[r.id]
      else tableRows[r.id] = r
    }
    persist({ ...cur, [table]: tableRows } as Data)
  }, [persist])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    clearTimeout(toastTimer.current) // or an older message's timer would hide this one early
    toastTimer.current = window.setTimeout(() => setToast(''), 3500)
  }, [])

  const handleError = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.code === 'unauthorized') onUnauthorized()
    else if (e instanceof ApiError && e.code === 'offline') showToast(t.errors.offline)
    else if (e instanceof ApiError) showToast(t.errors.saveWith(e.code, e.detail))
    else showToast(t.errors.saveWith('app', e instanceof Error ? e.message.slice(0, 80) : ''))
  }, [onUnauthorized, showToast])

  const syncNow = useCallback(async () => {
    if (syncing.current) return
    syncing.current = true
    try {
      // The first sync after opening the app asks for everything and replaces the phone's copy,
      // so anything the server doesn't have (a change that never got saved) disappears.
      const full = !fullDone.current
      const res = await api.sync(full ? '' : since.current)
      const next = { ...dataRef.current }
      for (const table of Object.keys(res.rows) as TableName[]) {
        const tableRows = full ? {} as Record<string, Base> : { ...next[table] } as Record<string, Base>
        if (full) {
          // Keep rows with a change still on its way to the server.
          for (const [id, r] of Object.entries((next[table] || {}) as Record<string, Base>)) if (latest.current.has(table + ':' + id)) tableRows[id] = r
        }
        for (const r of res.rows[table] as unknown as Base[]) {
          remember(table, r)
          if (latest.current.has(table + ':' + r.id)) continue // a newer change is on its way
          if (r.deleted) delete tableRows[r.id]
          else tableRows[r.id] = r
        }
        ;(next as Record<string, unknown>)[table] = tableRows
      }
      fullDone.current = true
      since.current = res.now
      setNames(res.config.names)
      setStartDate(res.config.startDate)
      persist(next as Data, { since: res.now, startDate: res.config.startDate, names: res.config.names })
    } catch (e) {
      if (e instanceof ApiError && e.code === 'unauthorized') onUnauthorized()
    } finally {
      syncing.current = false
      setLoaded(true)
    }
  }, [api, persist, onUnauthorized])

  // Load the saved copy first (instant), then sync and keep polling while visible.
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined
    idbGet<Saved>('kv', 'state').then((saved) => {
      if (saved) {
        since.current = saved.since
        dataRef.current = { ...EMPTY, ...saved.data }
        setData(dataRef.current)
        if (saved.names) setNames(saved.names)
        setStartDate(saved.startDate)
        setLoaded(true)
      }
      syncNow()
    })
    const start = () => { clearInterval(timer); timer = setInterval(syncNow, POLL_MS) }
    const onVisible = () => {
      if (document.visibilityState === 'visible') { syncNow(); start() } else clearInterval(timer)
    }
    start()
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [syncNow])

  // Optimistic write: show it now, then replace with the server's copy (or undo on error).
  // Changes to the same row go to the server one after another, in the order she made them.
  // Otherwise a quick delete (or untick) right after adding can reach the server before the add.
  const inOrder = useMemo(() => createQueue(), [])

  const optimistic = useCallback(async <T extends Base>(table: TableName, id: string, local: T | null, request: () => Promise<T>, opts: { missingIsDone?: boolean; after?: string; newestOnly?: boolean } = {}) => {
    const key = table + ':' + id
    const mine = (latest.current.get(key) || 0) + 1
    latest.current.set(key, mine)
    if (local) putRows(table, [local])
    // newestOnly: a change that a newer one has overtaken while it waited isn't sent at all.
    const send = () => opts.newestOnly && local && latest.current.get(key) !== mine ? Promise.resolve(local) : request()
    const settle = () => { if (latest.current.get(key) === mine) latest.current.delete(key) }
    try {
      // A session/note/reflection waits for its book's or show's own changes to reach the server first.
      const saved = await (opts.after ? inOrder(opts.after, () => inOrder(key, send)) : inOrder(key, send))
      if (saved === local) return saved // overtaken: the newer one is on its way
      remember(table, saved)
      // A newer change to this row is still on its way: keep showing that one.
      if (latest.current.get(key) === mine) putRows(table, [saved])
      settle()
      return saved
    } catch (e) {
      const newest = latest.current.get(key) === mine
      settle()
      if (opts.missingIsDone && e instanceof ApiError && e.code === 'not_found') {
        // Deleting something the server never had: it's gone either way.
        serverCopy.current.set(key, null)
        if (newest) putRows(table, [{ ...(local as Base), id, deleted: true }])
        return null
      }
      if (newest) {
        // Back to what the server really has (or remove it, if the server never had it).
        const cur = { ...dataRef.current[table] } as Record<string, Base>
        const known = serverCopy.current.get(key)
        if (known) cur[id] = known
        else delete cur[id]
        persist({ ...dataRef.current, [table]: cur } as Data)
      }
      handleError(e)
      return null
    }
  }, [putRows, persist, handleError, inOrder])

  const save = useCallback(<K extends TableName>(table: K, row: Partial<Tables[K]>) => {
    const id = row.id || newId()
    const existing = dataRef.current[table][id] as Tables[K] | undefined
    const now = new Date().toISOString()
    const owner = table === 'Moods' || table === 'Arrows' ? { user: session.user }
      : table === 'Notes' ? { author: session.user, reactions: {}, replies: [] }
      : table === 'Transactions' ? { source: 'manual', kind: 'manual', direction: 'out', reactions: {}, comments: [] }
      : table === 'Books' || table === 'Reflections' ? { reactions: {}, comments: [] } : {}
    const local = { ...(existing || { createdAt: now, deleted: false, ...owner }), ...row, id, updatedAt: now } as Tables[K]
    const parent = (local as unknown as { bookId?: string; showId?: string })
    const after = table === 'ReadingSessions' || table === 'BookNotes' ? 'Books:' + parent.bookId
      : table === 'Reflections' ? 'Shows:' + parent.showId : undefined
    const result = optimistic(table, id, local, () => api.upsert<Tables[K]>(table, { ...row, id }), { after, newestOnly: table === 'Arrows' }) // fast tapping sends one total, not one request per arrow
    if (table === 'Moods') {
      // One mood per person per day: drop any other copy for that day (on screen and after saving).
      const dropOthers = (keepId: string) => {
        const m = row as Partial<Tables['Moods']>
        const cur = { ...dataRef.current.Moods }
        for (const x of Object.values(cur)) if (x.user === session.user && x.date === m.date && x.id !== keepId) delete cur[x.id]
        persist({ ...dataRef.current, Moods: cur })
      }
      dropOthers(id)
      result.then((saved) => saved && dropOthers(saved.id))
    }
    return result
  }, [api, optimistic, persist, session.user])

  const remove = useCallback(async (table: TableName, id: string) => {
    const existing = dataRef.current[table][id]
    if (!existing) return
    await optimistic(table, id, { ...existing, deleted: true }, () => api.remove(table, id), { missingIsDone: true })
  }, [api, optimistic])

  const react = useCallback(async (table: TableName, id: string, emoji: string) => {
    const existing = dataRef.current[table][id] as Base & { reactions?: Record<string, string> }
    if (!existing || !REACTIONS.includes(emoji)) return
    const reactions = { ...(existing.reactions || {}) }
    if (reactions[session.user] === emoji) delete reactions[session.user]
    else reactions[session.user] = emoji
    await optimistic(table, id, { ...existing, reactions }, () => api.react(table, id, emoji))
  }, [api, optimistic, session.user])

  const comment = useCallback(async (table: TableName, id: string, text: string) => {
    const existing = dataRef.current[table][id] as Base & { replies?: Comment[]; comments?: Comment[] }
    if (!existing || !text.trim()) return
    const field = table === 'Notes' ? 'replies' : 'comments'
    const c: Comment = { id: newId(), user: session.user, text: text.trim(), at: new Date().toISOString() }
    await optimistic(table, id, { ...existing, [field]: [...(existing[field] || []), c] }, () => api.comment(table, id, text))
  }, [api, optimistic, session.user])

  // The letter's text only comes from the server when it opens, so this waits for it.
  const openLetter = useCallback(async (id: string) => {
    try {
      const row = await api.openLetter(id)
      putRows('Letters', [row])
      remember('Letters', row)
      return true
    } catch (e) {
      if (e instanceof ApiError && e.code === 'locked') showToast(t.letters.stillSealed)
      else handleError(e)
      return false
    }
  }, [api, putRows, handleError, showToast]) // remember only touches a ref

  const value: Store = { session, data, names, startDate, loaded, toast, api, syncNow, save, remove, react, comment, showToast, openLetter }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
