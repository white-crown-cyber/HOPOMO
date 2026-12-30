import { Router, type Request, type Response } from 'express'
import { requireAuth, requireVerified } from '../auth/middleware/auth.middleware.js'
import * as calls from './calls.service.js'

export const callsRouter = Router()

callsRouter.use(requireAuth, requireVerified)

const handle = (run: (request: Request, response: Response) => Promise<void>) =>
  async (request: Request, response: Response) => {
    try {
      await run(request, response)
    } catch (error) {
      console.error('Call route error:', error)
      response.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
    }
  }

callsRouter.get('/', handle(async (req, res) => { res.json({ success: true, call: calls.myCall(req.user!.id, req.query.held), iceServers: calls.iceServers() }) }))
callsRouter.get('/permission/:userId', handle(async (req, res) => { res.json({ success: true, permission: await calls.permission(req.user!.id, req.params.userId) }) }))
callsRouter.post('/permission/:userId', handle(async (req, res) => {
  const permission = await calls.setPermission(req.user!.id, req.params.userId, req.body?.action)
  if (permission === null) res.status(400).json({ success: false, message: 'That could not be done.' })
  else res.json({ success: true, permission })
}))
callsRouter.post('/start/:userId', handle(async (req, res) => {
  const result = await calls.startCall(req.user!.id, req.params.userId, req.body?.offer)
  if (result === 'busy') res.status(409).json({ success: false, message: 'They are on another call.' })
  else if (result === 'refused') res.status(403).json({ success: false, message: 'Voice calls are not on for this chat.' })
  else res.json({ success: true, id: result.id })
}))
callsRouter.post('/:id/answer', handle(async (req, res) => {
  if (calls.answerCall(req.user!.id, req.params.id, req.body?.answer)) res.json({ success: true })
  else res.status(409).json({ success: false, message: 'This call has ended.' })
}))
callsRouter.post('/:id/end', handle(async (req, res) => { calls.endCall(req.user!.id, req.params.id); res.json({ success: true }) }))
