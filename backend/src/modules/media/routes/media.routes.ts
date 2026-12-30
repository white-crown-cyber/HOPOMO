import { Router } from 'express'
import { requireAuth, requireVerified } from '../../auth/middleware/auth.middleware.js'
import { createUploadTicket } from '../services/storage.service.js'

export const mediaRouter = Router()

mediaRouter.use(requireAuth, requireVerified)

mediaRouter.post('/upload-ticket', (request, response) => {
  const kind = request.body?.kind
  if (kind !== 'photo' && kind !== 'video' && kind !== 'voice' && kind !== 'file') {
    response.status(400).json({ success: false, message: 'Invalid media type' })
    return
  }
  const ticket = createUploadTicket(request.user!.id, kind)
  if (!ticket) {
    response.status(503).json({ success: false, message: 'Photo and video upload is not set up on the server yet.' })
    return
  }
  response.json({ success: true, ticket })
})
