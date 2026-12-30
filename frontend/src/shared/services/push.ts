// Installing Hopomo like an app, and notifications for this device.
const OWNER = 'hopomo-push' // who turned notifications on here, and whether words are shown

type Saved = { userId: string; preview: boolean }
export function savedPush(): Saved | null {
  try { return JSON.parse(localStorage.getItem(OWNER) ?? 'null') as Saved | null } catch { return null }
}
const remember = (value: Saved | null) => {
  try { if (value) localStorage.setItem(OWNER, JSON.stringify(value)); else localStorage.removeItem(OWNER) } catch { /* not saved */ }
}

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function send(url: string, body?: unknown) {
  const res = await fetch(`/api/push${url}`, {
    method: body ? 'POST' : 'GET', credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error('Notifications could not be changed. Check your connection.')
  return (await res.json()) as { key?: string }
}

const bytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const same = (a: ArrayBuffer | null, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((v, i) => v === b[i])

async function current(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

export async function turnOnPush(userId: string, preview: boolean): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications are blocked. Allow them for Hopomo in your browser settings.')
  }
  await navigator.serviceWorker.register('/sw.js')
  const registration = await navigator.serviceWorker.ready
  const key = bytes((await send('/key')).key ?? '')
  let subscription = await registration.pushManager.getSubscription()
  if (subscription && !same(subscription.options.applicationServerKey, key)) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  await send('', { ...subscription.toJSON(), preview })
  remember({ userId, preview })
}

export async function turnOffPush(): Promise<void> {
  remember(null)
  if (!pushSupported()) return
  const subscription = await current()
  if (!subscription) return
  await send('/off', { endpoint: subscription.endpoint }).catch(() => {})
  await subscription.unsubscribe()
}

// After signing in again, tell the server about this device once more.
export function refreshPush(userId: string): void {
  const saved = savedPush()
  if (!pushSupported() || saved?.userId !== userId || Notification.permission !== 'granted') return
  void turnOnPush(userId, saved.preview).catch(() => {})
}

type InstallEvent = Event & { prompt: () => Promise<void> }
let waiting: InstallEvent | null = null
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())

export const installState = {
  subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  ready: () => waiting !== null,
}
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches

export async function install(): Promise<void> {
  await waiting?.prompt()
  waiting = null
  changed()
}

export function startAppShell(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    waiting = event as InstallEvent
    changed()
  })
  if (!('serviceWorker' in navigator)) return
  void navigator.serviceWorker.register('/sw.js').catch(() => {})
  // A tapped notification opens its page without reloading the app.
  navigator.serviceWorker.addEventListener('message', (event: MessageEvent<{ open?: string }>) => {
    const url = event.data?.open
    if (!url?.startsWith('/')) return
    window.history.pushState(null, '', url)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
}
