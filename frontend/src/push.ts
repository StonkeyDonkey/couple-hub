// Notifications on this phone. The server sends them (sendPush_ in backend/Code.js); this
// file asks for permission and tells the server where this phone can be reached.
import type { authed } from './api'

type Api = ReturnType<typeof authed>
export type PushState = 'unsupported' | 'off' | 'blocked' | 'on'

/** On an iPhone this is only supported when the app is opened from the Home Screen. */
export function pushState(): PushState {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return Notification.permission === 'granted' ? 'on' : Notification.permission === 'denied' ? 'blocked' : 'off'
}

/** Must be called straight from a tap: iPhones ignore the question otherwise. */
export async function turnOnPush(api: Api): Promise<PushState> {
  if ((await Notification.requestPermission()) === 'granted') await connectPush(api)
  return pushState()
}

/** Gives the server this phone's address. Safe to repeat; run at every start so it repairs itself. */
export async function connectPush(api: Api) {
  const { key } = await api.notifySettings()
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }))
  await api.pushSubscribe(sub.toJSON(), /iPhone|iPad|Mac|Android|Windows/.exec(navigator.userAgent)?.[0] ?? '')
}

/** On logout: this phone stops getting that person's notifications. */
export async function disconnectPush(api: Api) {
  if (pushState() !== 'on') return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await Promise.allSettled([api.pushUnsubscribe(sub.endpoint), sub.unsubscribe()])
}

function keyBytes(b64url: string) {
  return Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
}
