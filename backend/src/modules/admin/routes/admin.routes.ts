import { Router, type NextFunction, type Request, type Response } from 'express'
import { requireAuth, requireVerified } from '../../auth/middleware/auth.middleware.js'
import { actOnReport, listLog, listReports } from '../services/admin.service.js'

export const adminRouter = Router()

// To everyone else these addresses look like they do not exist.
export function requireAdmin(request: Request, response: Response, next: NextFunction): void {
  if (request.user?.role !== 'admin') {
    response.status(404).json({ success: false, message: 'Not found' })
    return
  }
  next()
}

adminRouter.use(requireAuth, requireVerified, requireAdmin)

const handle = (run: (request: Request, response: Response) => Promise<void>) =>
  async (request: Request, response: Response) => {
    try {
      await run(request, response)
    } catch (error) {
      console.error('Admin route error:', error)
      response.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
    }
  }

adminRouter.get('/reports', handle(async (req, res) => { res.json({ success: true, reports: await listReports(req.query.done === '1') }) }))
adminRouter.get('/log', handle(async (_req, res) => { res.json({ success: true, entries: await listLog() }) }))
adminRouter.post('/reports/:reportId', handle(async (req, res) => {
  const problem = await actOnReport(req.user!.id, req.params.reportId, req.body?.action, req.body?.note)
  if (problem) { res.status(400).json({ success: false, message: problem }); return }
  res.json({ success: true })
}))
