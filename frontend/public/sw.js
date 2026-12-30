// Notifications only. Nothing is cached, so the app is always the latest version.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

const openWindows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })

self.addEventListener('push', (event) => {
  const note = event.data ? event.data.json() : {}
  event.waitUntil(openWindows().then((windows) => {
    // Nothing to announce while Hopomo is on screen.
    if (windows.some((w) => w.focused && w.visibilityState === 'visible')) return undefined
    return self.registration.showNotification(note.title || 'Hopomo', {
      body: note.body || '',
      tag: note.tag,
      renotify: !!note.tag,
      icon: '/brand/app-icon-192.png',
      // A call stays on screen and buzzes like one.
      requireInteraction: !!note.ring,
      vibrate: note.ring ? [500, 250, 500, 250, 500, 250, 500] : undefined,
      data: { url: note.url || '/' },
    })
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data.url
  event.waitUntil(openWindows().then(async ([open]) => {
    if (!open) return self.clients.openWindow(url)
    await open.focus()
    open.postMessage({ open: url })
    return undefined
  }))
})
