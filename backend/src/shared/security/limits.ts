// Which actions are limited, and how much.
import type { Express, Request } from 'express'
import { SESSION_COOKIE_NAME } from '../../modules/auth/services/session.service.js'
import { rateLimit } from './rate-limit.js'

const MINUTE = 60_000
// On Render the visitor's own address comes in this header, which Cloudflare in front of it writes itself.
const address = (request: Request) => (process.env.RENDER && request.get('cf-connecting-ip')) || request.ip || 'unknown'
// The account being signed in to, or the signed-in session doing the action.
const account = (request: Request) => String(request.body?.identifier ?? request.body?.email ?? '').trim().toLowerCase().slice(0, 100)
// Only the sign-in cookie counts: an extra made-up cookie must not start a fresh count.
const session = (request: Request) => String(request.cookies?.[SESSION_COOKIE_NAME] ?? '') || address(request)

export function applyLimits(app: Express) {
  app.post('/api/auth/login',
    rateLimit({ max: 8, windowMs: 15 * MINUTE, onlyFailures: true, key: (r) => `${address(r)} ${account(r)}` }),
    rateLimit({ max: 50, windowMs: 15 * MINUTE, onlyFailures: true, key: address }))
  app.post('/api/auth/register', rateLimit({ max: 10, windowMs: 60 * MINUTE, key: address }))
  app.post('/api/auth/forgot-password', rateLimit({ max: 5, windowMs: 60 * MINUTE, key: account }))
  app.post('/api/auth/reset-password', rateLimit({ max: 10, windowMs: 15 * MINUTE, onlyFailures: true, key: (r) => `${address(r)} ${account(r)}` }))
  app.post('/api/auth/delete-account', rateLimit({ max: 8, windowMs: 15 * MINUTE, onlyFailures: true, key: session }))
  app.post('/api/social/reports', rateLimit({ max: 20, windowMs: 60 * MINUTE, key: session }))
  app.post('/api/stories', rateLimit({ max: 20, windowMs: 10 * MINUTE, key: session }))
  app.post('/api/posts', rateLimit({ max: 20, windowMs: 10 * MINUTE, key: session }))
  app.post('/api/media/upload-ticket', rateLimit({ max: 30, windowMs: 10 * MINUTE, key: session }))
  app.post('/api/auth/change-password', rateLimit({ max: 8, windowMs: 15 * MINUTE, onlyFailures: true, key: session }))
  app.use(['/api/social/follow', '/api/social/like', '/api/social/comment-like', '/api/social/save', '/api/social/repost'], rateLimit({ max: 120, windowMs: MINUTE, key: session }))
  app.get('/api/social/search', rateLimit({ max: 60, windowMs: MINUTE, key: session }))
  app.post('/api/relay/:chatId', rateLimit({ max: 60, windowMs: MINUTE, key: session }))
  app.post('/api/relay/crews', rateLimit({ max: 10, windowMs: 60 * MINUTE, key: session }))
  app.post('/api/relay/crews/:crewId/members', rateLimit({ max: 30, windowMs: 10 * MINUTE, key: session }))
  app.post('/api/relay/messages/:id/forward', rateLimit({ max: 20, windowMs: MINUTE, key: session }))
  app.post(['/api/calls/start/:userId', '/api/calls/permission/:userId'], rateLimit({ max: 15, windowMs: 10 * MINUTE, key: session }))
  app.post('/api/social/comments/:postId', rateLimit({ max: 15, windowMs: MINUTE, key: session }))
}
