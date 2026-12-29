// The last stop for anything that went wrong: the reason goes to the log, never to the visitor.
import type { ErrorRequestHandler } from 'express'

export const errorHandler: ErrorRequestHandler = (error, request, response, next) => {
  if (response.headersSent) return next(error)
  // A badly formed or too large request is the sender's mistake, not the server's.
  const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 500 ? error.status : 500
  if (status === 500) console.error(`${new Date().toISOString()} ${request.method} ${request.path} failed:`, error)
  response.status(status).json({ success: false, message: status === 500 ? 'Something went wrong. Please try again.' : 'That request could not be read.' })
}
