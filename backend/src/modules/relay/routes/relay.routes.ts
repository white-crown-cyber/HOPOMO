import { Router, type Request, type Response } from 'express'
import { requireAuth, requireVerified } from '../../auth/middleware/auth.middleware.js'
import { allows } from '../../social/services/preferences.service.js'
import * as actions from '../services/actions.service.js'
import type { Chat } from '../services/chat.js'
import * as crew from '../services/crew.service.js'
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

const done = (response: Response, ok: unknown, message = 'That could not be done.') => {
  if (ok) response.json({ success: true })
  else response.status(400).json({ success: false, message })
}

relayRouter.get('/', handle(async (req, res) => { res.json({ success: true, ...(await getChats(req.user!.id)) }) }))
relayRouter.get('/events', (req, res) => { listen(req.user!.id, res) })

// Crews. These come before the "/:chatId" routes.
relayRouter.get('/crews/candidates', handle(async (req, res) => { res.json({ success: true, people: await crew.candidates(req.user!.id) }) }))
relayRouter.post('/crews', handle(async (req, res) => {
  const id = await crew.createCrew(req.user!.id, req.body ?? {})
  if (!id) { res.status(400).json({ success: false, message: 'The Crew could not be made. Give it a name.' }); return }
  res.status(201).json({ success: true, id })
}))
relayRouter.get('/invite/:code', handle(async (req, res) => {
  const preview = await crew.invitePreview(req.user!.id, req.params.code)
  if (!preview) { res.status(404).json({ success: false, message: 'This invite link no longer works.' }); return }
  res.json({ success: true, preview })
}))
relayRouter.post('/invite/:code', handle(async (req, res) => {
  const id = await crew.joinByCode(req.user!.id, req.params.code)
  if (!id) { res.status(400).json({ success: false, message: 'You cannot join this Crew.' }); return }
  res.json({ success: true, id })
}))
relayRouter.get('/crews/:crewId', handle(async (req, res) => {
  const info = await crew.crewInfo(req.user!.id, req.params.crewId)
  if (!info) { res.status(404).json({ success: false, message: 'You are not in this Crew.' }); return }
  res.json({ success: true, info })
}))
relayRouter.post('/crews/:crewId', handle(async (req, res) => { done(res, await crew.updateCrew(req.user!.id, req.params.crewId, req.body ?? {})) }))
relayRouter.post('/crews/:crewId/members', handle(async (req, res) => {
  done(res, await crew.addMembers(req.user!.id, req.params.crewId, req.body?.members), 'Nobody could be added.')
}))
relayRouter.post('/crews/:crewId/members/:userId', handle(async (req, res) => {
  const { crewId, userId } = req.params
  done(res, req.body?.remove === true ? await crew.removeMember(req.user!.id, crewId, userId) : await crew.setRole(req.user!.id, crewId, userId, req.body?.role))
}))
relayRouter.post('/crews/:crewId/mute', handle(async (req, res) => { done(res, await crew.setMuted(req.user!.id, req.params.crewId, req.body?.on === true)) }))
relayRouter.post('/crews/:crewId/invite', handle(async (req, res) => { done(res, await crew.resetInvite(req.user!.id, req.params.crewId)) }))
relayRouter.post('/crews/:crewId/leave', handle(async (req, res) => { done(res, await crew.leaveCrew(req.user!.id, req.params.crewId)) }))
relayRouter.post('/crews/:crewId/close', handle(async (req, res) => { done(res, await crew.closeCrew(req.user!.id, req.params.crewId)) }))

// One message.
relayRouter.post('/messages/:id/react', handle(async (req, res) => { done(res, await actions.react(req.user!.id, req.params.id, req.body?.emoji)) }))
relayRouter.post('/messages/:id/edit', handle(async (req, res) => {
  done(res, await actions.edit(req.user!.id, req.params.id, req.body?.text), `A message can be edited for ${actions.EDIT_MINUTES} minutes.`)
}))
relayRouter.post('/messages/:id/delete', handle(async (req, res) => { done(res, await actions.remove(req.user!.id, req.params.id, req.body?.everyone === true)) }))
relayRouter.post('/messages/:id/star', handle(async (req, res) => { done(res, await actions.star(req.user!.id, req.params.id, req.body?.on === true)) }))
relayRouter.post('/messages/:id/pin', handle(async (req, res) => { done(res, await actions.pin(req.user!.id, req.params.id, req.body?.on === true)) }))
relayRouter.post('/messages/:id/vote', handle(async (req, res) => { done(res, await actions.vote(req.user!.id, req.params.id, req.body?.choice)) }))
relayRouter.post('/messages/:id/forward', handle(async (req, res) => {
  const me = req.user!.id
  const maySend = async (chat: Chat) => chat.crew ? chat.crew.whoSends === 'all' || chat.member.role !== 'member' : allows(chat.other, me, 'messageFrom')
  done(res, await actions.forward(me, req.params.id, req.body?.to, maySend), 'It could not be forwarded.')
}))

// One conversation.
relayRouter.get('/:chatId/older', handle(async (req, res) => { res.json({ success: true, ...(await getOlder(req.user!.id, req.params.chatId, req.query.before)) }) }))
relayRouter.get('/:chatId/search', handle(async (req, res) => { res.json({ success: true, messages: await actions.search(req.user!.id, req.params.chatId, req.query.q) }) }))
relayRouter.get('/:chatId/starred', handle(async (req, res) => { res.json({ success: true, messages: await actions.starred(req.user!.id, req.params.chatId) }) }))
relayRouter.post('/:chatId/prefs', handle(async (req, res) => { done(res, await actions.setChatPref(req.user!.id, req.params.chatId, req.body ?? {})) }))
relayRouter.post('/:chatId/clear', handle(async (req, res) => { done(res, await actions.clearChat(req.user!.id, req.params.chatId)) }))
relayRouter.post('/:chatId/timer', handle(async (req, res) => { done(res, await actions.setTimer(req.user!.id, req.params.chatId, req.body?.seconds)) }))

relayRouter.post('/:chatId', handle(async (req, res) => {
  const b = req.body ?? {}
  const message = await sendMessage(req.user!.id, req.params.chatId, b.text, b.postId, b.mediaUrl, b.mediaKind, b.key, { replyTo: b.replyTo, fileName: b.fileName, poll: b.poll })
  if (!message) { res.status(400).json({ success: false, message: 'Message could not be sent.' }); return }
  res.status(201).json({ success: true, message })
}))
relayRouter.post('/:chatId/typing', handle(async (req, res) => {
  await setTyping(req.user!.id, req.params.chatId)
  res.json({ success: true })
}))
relayRouter.post('/:chatId/seen', handle(async (req, res) => {
  await markSeen(req.user!.id, req.params.chatId)
  res.json({ success: true })
}))
relayRouter.post('/:chatId/answer', handle(async (req, res) => { done(res, await answerRequest(req.user!.id, req.params.chatId, req.body?.accept === true)) }))
