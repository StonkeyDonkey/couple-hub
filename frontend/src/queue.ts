/**
 * Runs requests for the same key one after another, in the order they were made
 * (a failed one does not block the next). Different keys run side by side.
 */
export function createQueue() {
  const queues = new Map<string, Promise<unknown>>()
  return function inOrder<T>(key: string, request: () => Promise<T>): Promise<T> {
    const prev = queues.get(key) || Promise.resolve()
    const next = prev.catch(() => {}).then(request)
    queues.set(key, next)
    next.catch(() => {}).finally(() => { if (queues.get(key) === next) queues.delete(key) })
    return next
  }
}
