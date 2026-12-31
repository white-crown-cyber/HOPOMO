// Error reports for the live server, so faults are seen without waiting for someone to complain.
// Only the error itself goes out: no request data, no cookies, and nothing that looks like personal data.
import * as Sentry from '@sentry/node'

const DSN = 'https://f0e98bf038451e2c9d8935a6f07145a0@o4512692492500992.ingest.us.sentry.io/4512694913662976' // public by design

// Database errors quote the values of the query, and addresses can carry invite codes.
export const scrub = (text: string) => text
  .replace(/params:[\s\S]*/i, 'params: [removed]')
  .replace(/[^\s@"']+@[^\s@"']+\.[a-z]{2,}/gi, '[email]')
  .replace(/\/(join|api\/pictures)\/[A-Za-z0-9_-]+/g, '/$1/[removed]')

if (process.env.NODE_ENV === 'production') {
  Sentry.init({
    dsn: DSN,
    dataCollection: { userInfo: false, cookies: false, httpHeaders: { request: false, response: false }, httpBodies: [], urlQueryParams: false }, // collect nothing about people
    maxBreadcrumbs: 0,
    // The routes catch their own errors and log them, so the log is where they are picked up.
    integrations: [Sentry.captureConsoleIntegration({ levels: ['error'] })],
    beforeSend(event) {
      delete event.request
      delete event.user
      delete event.extra
      if (event.message) event.message = scrub(event.message)
      for (const item of event.exception?.values ?? []) if (item.value) item.value = scrub(item.value)
      return event
    },
  })
}
