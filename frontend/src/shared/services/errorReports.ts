// Sends crashes on people's devices to us. Loaded after the app, and only on the live site.
const DSN = 'https://f0e98bf038451e2c9d8935a6f07145a0@o4512692492500992.ingest.us.sentry.io/4512694913662976' // public by design

const scrub = (text: string) => text.replace(/\/join\/[A-Za-z0-9_-]+/g, '/join/[removed]').replace(/[^\s@"']+@[^\s@"']+\.[a-z]{2,}/gi, '[email]')

export function startErrorReports(): void {
  if (!import.meta.env.PROD) return
  void import('@sentry/browser').then((Sentry) => {
    Sentry.init({
      dsn: DSN,
      dataCollection: { userInfo: false, cookies: false, httpHeaders: { request: false, response: false }, httpBodies: [], urlQueryParams: false }, // collect nothing about people
      maxBreadcrumbs: 0, // no record of taps, typed words or requests
      beforeSend(event) {
        if (event.request?.url) event.request = { url: scrub(event.request.url), headers: { 'User-Agent': navigator.userAgent } }
        if (event.message) event.message = scrub(event.message)
        for (const item of event.exception?.values ?? []) if (item.value) item.value = scrub(item.value)
        return event
      },
    })
  }).catch(() => {})
}
