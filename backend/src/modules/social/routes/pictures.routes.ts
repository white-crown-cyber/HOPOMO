import { Router } from 'express'
import { eq } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { users } from '../../../db/schema.js'
import { requireAuth } from '../../auth/middleware/auth.middleware.js'

export const picturesRouter = Router()

picturesRouter.get('/:userId/:kind', requireAuth, async (request, response) => {
  try {
    const { userId, kind } = request.params
    const column = kind === 'avatar' ? users.avatarUrl : kind === 'banner' ? users.bannerUrl : null
    const [row] = column ? await db.select({ value: column }).from(users).where(eq(users.id, userId)).limit(1) : []
    const data = row?.value?.match(/^data:image\/jpeg;base64,(.+)$/)?.[1]
    if (!data) { response.status(404).end(); return }
    // The address changes when the picture does, so it can be kept for a long time.
    response.setHeader('Cache-Control', 'private, max-age=31536000, immutable')
    response.type('image/jpeg').send(Buffer.from(data, 'base64'))
  } catch (error) {
    console.error('Picture route error:', error)
    response.status(500).end()
  }
})
