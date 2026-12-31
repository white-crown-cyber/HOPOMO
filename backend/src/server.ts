import 'dotenv/config'
import './config/sentry.js'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'

import { callsRouter } from './modules/calls/calls.routes.js'
import { pushRouter } from './modules/push/push.routes.js'
import { updateLocalDatabase } from './config/update-local-database.js'
import { securityHeaders } from './shared/security/headers.js'
import { applyLimits } from './shared/security/limits.js'
import { errorHandler } from './shared/errors.js'
import { picturesRouter } from './modules/social/routes/pictures.routes.js'
import { adminRouter } from './modules/admin/routes/admin.routes.js'
import { healthRouter } from './modules/health/health.routes.js'
import { authRouter } from './modules/auth/routes/auth.routes.js'
import { postsRouter } from './modules/posts/routes/posts.routes.js'
import { socialRouter } from './modules/social/routes/social.routes.js'
import { clearExpiredMessages } from './modules/relay/services/relay.service.js'
import { relayRouter } from './modules/relay/routes/relay.routes.js'
import { clearExpired } from './modules/stories/services/stories.service.js'
import { storiesRouter } from './modules/stories/routes/stories.routes.js'
import { mediaRouter } from './modules/media/routes/media.routes.js'

const app = express()
const port = Number(process.env.PORT ?? 4000)

const frontendOrigin = new URL(
  process.env.FRONTEND_URL ?? 'http://localhost:5173',
).origin

app.disable('x-powered-by')
// Set TRUST_PROXY=1 when deployed behind the host's proxy, so limits see each visitor's own address.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY))
app.use(securityHeaders)

app.use(cors({
  origin: frontendOrigin,
  credentials: true,
}))

app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
applyLimits(app)

app.use('/api/health', healthRouter)
app.use('/api/auth', authRouter)
app.use('/api/posts', postsRouter)
app.use('/api/media', mediaRouter)
app.use('/api/relay', relayRouter)
app.use('/api/social', socialRouter)
app.use('/api/stories', storiesRouter)
app.use('/api/admin', adminRouter)
app.use('/api/pictures', picturesRouter)
app.use('/api/push', pushRouter)
app.use('/api/calls', callsRouter)
app.use('/api', (_request, response) => { response.status(404).json({ success: false, message: 'Not found' }) })

// Live server: the built app comes from the same address as the API, so the sign-in cookie just works.
const site = fileURLToPath(new URL('../../frontend/dist/', import.meta.url))
if (process.env.NODE_ENV === 'production' && existsSync(site)) {
  app.use(express.static(site))
  app.get('*', (_request, response) => { response.sendFile('index.html', { root: site }) })
}

app.use(errorHandler)

await updateLocalDatabase()

// Stories older than a day and expired messages are removed every hour, also when nobody is looking.
setInterval(() => { void clearExpiredMessages().catch((error) => console.error('Clearing old messages failed:', error)) }, 60 * 60 * 1000).unref()
setInterval(() => { void clearExpired().catch((error) => console.error('Clearing old stories failed:', error)) }, 60 * 60 * 1000).unref()

app.listen(port, () => {
  console.log(`HOPOMO API running at http://localhost:${port}`)
})