
import { Router } from 'express'
import { client } from '../../config/database.js'

export const healthRouter = Router()

healthRouter.get('/', async (_request, response) => {
  try {
    await client.execute('SELECT 1')

    response.json({
      status: 'ok',
      service: 'hopomo-api',
      database: 'connected',
    })
  } catch (error) {
    console.error('Database connection failed:', error)

    response.status(503).json({
      status: 'error',
      database: 'disconnected',
    })
  }
})