import { Router, type Request, type Response } from 'express'
import { requireAuth, requireVerified } from '../../auth/middleware/auth.middleware.js'
import { answerFollowRequest, removeFollower, setPrivate, addComment, getActivity, getMyCircle, getPerson, listComments, listFollows, recordVisit, searchPeople, suggestions, setCommentLike, setFollow, setLike, setRepost, setSave, hidePost } from '../services/social.service.js'

import { getPreferences, markRead, setPreferences } from '../services/preferences.service.js'
import { addReport, listBlocked, setBlock } from '../services/safety.service.js'

export const socialRouter = Router()

socialRouter.use(requireAuth, requireVerified)

// One place for errors, so a database problem never crashes the server.
const handle = (run: (request: Request, response: Response) => Promise<void>) =>
  async (request: Request, response: Response) => {
    try {
      await run(request, response)
    } catch (error) {
      console.error('Social route error:', error)
      response.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
    }
  }

const done = (response: Response, ok: boolean) =>
  response.status(ok ? 200 : 400).json(ok ? { success: true } : { success: false, message: 'That could not be done.' })

socialRouter.get('/me', handle(async (req, res) => { res.json({ success: true, ...(await getMyCircle(req.user!.id)) }) }))

socialRouter.get('/users/:userId', handle(async (req, res) => {
  const person = await getPerson(req.user!.id, req.params.userId)
  if (!person) { res.status(404).json({ success: false, message: 'Signature not found' }); return }
  res.json({ success: true, person })
}))

socialRouter.get('/users/:userId/:kind', handle(async (req, res) => {
  const { userId, kind } = req.params
  if (kind !== 'followers' && kind !== 'following') { res.status(404).json({ success: false, message: 'Not found' }); return }
  const people = await listFollows(req.user!.id, userId, kind)
  if (!people) { res.status(403).json({ success: false, message: 'This Signature is private.' }); return }
  res.json({ success: true, people })
}))

const follow = (on: boolean) => handle(async (req, res) => {
  const state = await setFollow(req.user!.id, req.params.userId, on)
  if (!state) { done(res, false); return }
  res.json({ success: true, state })
})
socialRouter.put('/follow/:userId', follow(true))
socialRouter.delete('/follow/:userId', follow(false))
socialRouter.put('/requests/:userId', handle(async (req, res) => { done(res, await answerFollowRequest(req.user!.id, req.params.userId, true)) }))
socialRouter.delete('/requests/:userId', handle(async (req, res) => { done(res, await answerFollowRequest(req.user!.id, req.params.userId, false)) }))
socialRouter.delete('/followers/:userId', handle(async (req, res) => { done(res, await removeFollower(req.user!.id, req.params.userId)) }))
socialRouter.put('/private', handle(async (req, res) => { done(res, await setPrivate(req.user!.id, req.body?.private === true)) }))
socialRouter.put('/like/:postId', handle(async (req, res) => { done(res, await setLike(req.user!.id, req.params.postId, true)) }))
socialRouter.delete('/like/:postId', handle(async (req, res) => { done(res, await setLike(req.user!.id, req.params.postId, false)) }))

socialRouter.put('/save/:postId', handle(async (req, res) => { done(res, await setSave(req.user!.id, req.params.postId, true)) }))
socialRouter.delete('/save/:postId', handle(async (req, res) => { done(res, await setSave(req.user!.id, req.params.postId, false)) }))
socialRouter.put('/repost/:postId', handle(async (req, res) => { done(res, await setRepost(req.user!.id, req.params.postId, true, req.body?.note)) }))
socialRouter.delete('/repost/:postId', handle(async (req, res) => { done(res, await setRepost(req.user!.id, req.params.postId, false)) }))

socialRouter.get('/comments/:postId', handle(async (req, res) => { res.json({ success: true, ...(await listComments(req.user!.id, req.params.postId, req.query.after)) }) }))

socialRouter.post('/comments/:postId', handle(async (req, res) => {
  const comment = await addComment(req.user!.id, req.params.postId, req.body?.text, req.body?.parentId)
  if (!comment) { res.status(400).json({ success: false, message: 'Comment could not be posted.' }); return }
  res.status(201).json({ success: true, comment })
}))

socialRouter.get('/suggestions', handle(async (req, res) => { res.json({ success: true, people: await suggestions(req.user!.id) }) }))
socialRouter.get('/search', handle(async (req, res) => { res.json({ success: true, people: await searchPeople(req.user!.id, req.query.q) }) }))
socialRouter.get('/activity', handle(async (req, res) => { res.json({ success: true, ...(await getActivity(req.user!.id)) }) }))
socialRouter.post('/visits/:userId', handle(async (req, res) => { done(res, await recordVisit(req.user!.id, req.params.userId)) }))

socialRouter.get('/blocks', handle(async (req, res) => { res.json({ success: true, people: await listBlocked(req.user!.id) }) }))
socialRouter.put('/blocks/:userId', handle(async (req, res) => { done(res, await setBlock(req.user!.id, req.params.userId, true)) }))
socialRouter.delete('/blocks/:userId', handle(async (req, res) => { done(res, await setBlock(req.user!.id, req.params.userId, false)) }))
socialRouter.get('/preferences', handle(async (req, res) => { res.json({ success: true, preferences: await getPreferences(req.user!.id) }) }))
socialRouter.put('/preferences', handle(async (req, res) => { done(res, await setPreferences(req.user!.id, req.body ?? {})) }))
socialRouter.post('/activity/read', handle(async (req, res) => { done(res, await markRead(req.user!.id, req.body?.ids)) }))
socialRouter.post('/hidden/:postId', handle(async (req, res) => { done(res, await hidePost(req.user!.id, req.params.postId)) }))
socialRouter.post('/reports', handle(async (req, res) => { done(res, await addReport(req.user!.id, req.body?.type, req.body?.targetId, req.body?.reason)) }))
socialRouter.put('/comment-like/:commentId', handle(async (req, res) => { done(res, await setCommentLike(req.user!.id, req.params.commentId, true)) }))
socialRouter.delete('/comment-like/:commentId', handle(async (req, res) => { done(res, await setCommentLike(req.user!.id, req.params.commentId, false)) }))
