import { Router, type Request, type Response } from 'express'
import { requireAuth, requireVerified } from '../../auth/middleware/auth.middleware.js'
import { addStory, deleteStory, listStories, viewStory } from '../services/stories.service.js'

export const storiesRouter = Router()

storiesRouter.use(requireAuth, requireVerified)

const handle = (run: (request: Request, response: Response) => Promise<void>) =>
  async (request: Request, response: Response) => {
    try {
      await run(request, response)
    } catch (error) {
      console.error('Story route error:', error)
      response.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
    }
  }

const done = (response: Response, ok: boolean) =>
  response.status(ok ? 200 : 400).json(ok ? { success: true } : { success: false, message: 'That could not be done.' })

storiesRouter.get('/', handle(async (req, res) => { res.json({ success: true, groups: await listStories(req.user!.id) }) }))
storiesRouter.post('/', handle(async (req, res) => {
  const result = await addStory(req.user!.id, req.body?.kind, req.body?.mediaUrl, req.body?.audience)
  if (typeof result === 'string') res.status(400).json({ success: false, message: result })
  else done(res, result)
}))
storiesRouter.post('/:storyId/view', handle(async (req, res) => { done(res, await viewStory(req.user!.id, req.params.storyId)) }))
storiesRouter.delete('/:storyId', handle(async (req, res) => { done(res, await deleteStory(req.user!.id, req.params.storyId)) }))
