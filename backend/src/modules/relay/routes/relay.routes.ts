import { Router, type Request, type Response } from 'express'
import { requireAuth, requireVerified } from '../../auth/middleware/auth.middleware.js'
import { listen } from '../services/live.js'
import { answerRequest, getChats, getOlder, markSeen, sendMessage, setTyping } from '../services/relay.service.js'

export const relayRouter = Router()

relayRouter.use(requireAuth, requireVerified)

const handle = (run: (request: Request, response: Response) => Promise<void>) =>
  async (request: Request, response: Response) => {
    try {
      await run(request, response)
    } catch (error) {
      console.error('Relay route error:', error)
      response.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
    }
  }

relayRouter.get('/', handle(async (req, res) => { res.json({ success: true, ...(await getChats(req.user!.id)) }) }))

relayRouter.get('/events', (req, res) => { listen(req.user!.id, res) })
relayRouter.get('/:userId/older', handle(async (req, res) => { res.json({ success: true, ...(await getOlder(req.user!.id, req.params.userId, req.query.before)) }) }))

relayRouter.post('/:userId', handle(async (req, res) => {
  const message = await sendMessage(req.user!.id, req.params.userId, req.body?.text, req.body?.postId, req.body?.mediaUrl, req.body?.mediaKind, req.body?.key)
  if (!message) { res.status(400).json({ success: false, message: 'Message could not be sent.' }); return }
  res.status(201).json({ success: true, message })
}))

relayRouter.post('/:userId/typing', handle(async (req, res) => {
  setTyping(req.user!.id, req.params.userId)
  res.json({ success: true })
}))

relayRouter.post('/:userId/seen', handle(async (req, res) => {
  await markSeen(req.user!.id, req.params.userId)
  res.json({ success: true })
}))

relayRouter.post('/:userId/answer', handle(async (req, res) => {
  const ok = await answerRequest(req.user!.id, req.params.userId, req.body?.accept === true)
  res.status(ok ? 200 : 400).json({ success: ok })
}))
