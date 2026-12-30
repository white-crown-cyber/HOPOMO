import { Router } from 'express'
import { requireAuth, requireVerified } from '../auth/middleware/auth.middleware.js'
import { SESSION_COOKIE_NAME } from '../auth/services/session.service.js'
import { pushKeys, subscribe, unsubscribe } from './push.service.js'

export const pushRouter = Router()

pushRouter.use(requireAuth, requireVerified)

pushRouter.get('/key', (_request, response) => { response.json({ success: true, key: pushKeys().publicKey }) })

pushRouter.post('/', async (request, response) => {
  try {
    const ok = await subscribe(request.user!.id, String(request.cookies?.[SESSION_COOKIE_NAME] ?? ''), request.body ?? {})
    if (ok) response.json({ success: true })
    else response.status(400).json({ success: false, message: 'Notifications could not be turned on.' })
  } catch (error) {
    console.error('Push subscribe failed:', error)
    response.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
  }
})

pushRouter.post('/off', async (request, response) => {
  try {
    await unsubscribe(request.user!.id, request.body?.endpoint)
    response.json({ success: true })
  } catch (error) {
    console.error('Push unsubscribe failed:', error)
    response.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
  }
})
