import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { healthRouter } from './modules/health/health.routes.js'

const app = express()
const port = Number(process.env.PORT ?? 4000)

app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json({ limit: '1mb' }))
app.use('/api/health', healthRouter)

app.listen(port, () => {
  console.log(`HOPOMO API running at http://localhost:${port}`)
})
