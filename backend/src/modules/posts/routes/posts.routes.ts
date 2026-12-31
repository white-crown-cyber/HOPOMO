import { Router } from 'express'
import { requireAuth, requireVerified } from '../../auth/middleware/auth.middleware.js'
import {
  addView,
  createPost,
  getPostById,
  getPostsFeed,
  getRankedFeed,
  getUserPosts,
  deletePost,
  updatePost,
  getMarkedPosts,
  type CreatePostInput,
} from '../services/posts.service.js'

// Between 1 and 50. A negative number would mean "no limit" to the database.
const pageSize = (raw: unknown) => {
  const n = typeof raw === 'string' ? parseInt(raw, 10) : NaN
  return Number.isNaN(n) ? undefined : Math.min(Math.max(n, 1), 50)
}

export const postsRouter = Router()

// All post routes require authentication
postsRouter.use(requireAuth, requireVerified)

postsRouter.post('/:postId/view', async (request, response) => {
  try {
    response.json({ success: await addView(request.user!.id, request.params.postId) })
  } catch (error) {
    console.error('Add view route error:', error)
    response.status(500).json({ success: false, message: 'Something went wrong.' })
  }
})

// Create a post
postsRouter.post('/', async (request, response) => {
  try {
    const { kind, destination, text, mediaUrl, posterUrl, videoDurationSec, videoAspectRatio, visibility, moreMedia, thumbnail } =
      request.body ?? {}

    const input: CreatePostInput = {
      authorId: request.user!.id,
      visibility,
      moreMedia: Array.isArray(moreMedia) ? moreMedia.filter((u): u is string => typeof u === 'string') : undefined,
      thumbnail: typeof thumbnail === 'string' && thumbnail ? thumbnail : undefined,
      kind,
      destination,
      text: typeof text === 'string' ? text : '',
      mediaUrl: typeof mediaUrl === 'string' ? mediaUrl : undefined,
      posterUrl: typeof posterUrl === 'string' ? posterUrl : undefined,
      videoDurationSec:
        typeof videoDurationSec === 'number' ? videoDurationSec : undefined,
      videoAspectRatio:
        typeof videoAspectRatio === 'number' ? videoAspectRatio : undefined,
    }

    const result = await createPost(input)

    response.status(result.success ? 201 : 400).json(result)
  } catch (error) {
    console.error('Create post route error:', error)
    response.status(500).json({
      success: false,
      message: 'Unable to create post',
    })
  }
})

// Get feed (home timeline) - paginated
postsRouter.get('/feed', async (request, response) => {
  try {
    const cursor = typeof request.query.cursor === 'string' ? request.query.cursor : undefined
    const kind = typeof request.query.kind === 'string' ? request.query.kind : undefined
    const destination = typeof request.query.destination === 'string' ? request.query.destination : undefined
    const limit = pageSize(request.query.limit)

    const shared = { cursor, limit, destination: destination as 'snips' | 'home' | undefined, viewerId: request.user!.id }
    const result = request.query.sort === 'top'
      ? await getRankedFeed(shared)
      : await getPostsFeed({ ...shared, kind: kind as CreatePostInput['kind'] })

    response.status(result.success ? 200 : 500).json(result)
  } catch (error) {
    console.error('Get feed route error:', error)
    response.status(500).json({
      success: false,
      message: 'Unable to retrieve feed',
    })
  }
})

// Get user's posts - paginated
postsRouter.get('/user/:userId', async (request, response) => {
  try {
    const { userId } = request.params
    const cursor = typeof request.query.cursor === 'string' ? request.query.cursor : undefined
    const limit = pageSize(request.query.limit)

    const result = await getUserPosts(userId, { cursor, limit, viewerId: request.user!.id })

    response.status(result.success ? 200 : 500).json(result)
  } catch (error) {
    console.error('Get user posts route error:', error)
    response.status(500).json({
      success: false,
      message: 'Unable to retrieve posts',
    })
  }
})

// My saved and reposted posts
for (const list of ['saves', 'reposts'] as const) {
  postsRouter.get(`/mine/${list}`, async (request, response) => {
    try {
      response.json({ success: true, posts: await getMarkedPosts(request.user!.id, list) })
    } catch (error) {
      console.error('Get marked posts route error:', error)
      response.status(500).json({ success: false, message: 'Unable to retrieve posts' })
    }
  })
}

// Get a single post by ID
postsRouter.get('/:postId', async (request, response) => {
  try {
    const { postId } = request.params

    const result = await getPostById(postId, request.user!.id)

    response.status(result.success ? 200 : 404).json(result)
  } catch (error) {
    console.error('Get post route error:', error)
    response.status(500).json({
      success: false,
      message: 'Unable to retrieve post',
    })
  }
})

// Edit a post (ownership enforced in service)
postsRouter.patch('/:postId', async (request, response) => {
  const { text, visibility } = request.body ?? {}
  const result = await updatePost(request.params.postId, request.user!.id, { text, visibility })
  response.status(result.success ? 200 : 400).json(result)
})

// Delete a post (ownership enforced in service)
postsRouter.delete('/:postId', async (request, response) => {
  try {
    const { postId } = request.params
    const userId = request.user!.id

    const result = await deletePost(postId, userId)

    response.status(result.success ? 200 : 403).json(result)
  } catch (error) {
    console.error('Delete post route error:', error)
    response.status(500).json({
      success: false,
      message: 'Unable to delete post',
    })
  }
})