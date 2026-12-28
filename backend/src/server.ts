import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'

import { updateLocalDatabase } from './config/update-local-database.js'
import { securityHeaders } from './shared/security/headers.js'
import { applyLimits } from './shared/security/limits.js'
import { healthRouter } from './modules/health/health.routes.js'
import { authRouter } from './modules/auth/routes/auth.routes.js'
import { postsRouter } from './modules/posts/routes/posts.routes.js'
import { socialRouter } from './modules/social/routes/social.routes.js'
import { relayRouter } from './modules/relay/routes/relay.routes.js'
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

await updateLocalDatabase()

app.listen(port, () => {
  console.log(`HOPOMO API running at http://localhost:${port}`)
})