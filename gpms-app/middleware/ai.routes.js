import { Router } from '../backend/node_modules/express/index.js'
import { requirePermission } from '../backend/src/lib/auth.js'
import { getSnapshotHistory, getSuperAdminAIAnalytics } from './aiAnalytics.service.js'

export const aiRouter = Router()

const checkAccess = (req, res, next) => {
  if (req.user?.role === 'admin' || req.user?.permissions?.has('analytics')) {
    return next()
  }
  return requirePermission('analytics')(req, res, next)
}

/**
 * GET /api/v1/ai/analytics
 * Restricted to Super Admin or users with admin permissions.
 * Delivers comprehensive KPI cards (logistics volume, values) + LLM insights + previous snapshot.
 */
aiRouter.get('/analytics', checkAccess, async (req, res, next) => {
  try {
    const data = await getSuperAdminAIAnalytics()
    res.json(data)
  } catch (err) {
    next(err)
  }
})

/**
 * GET /api/v1/ai/history
 * Returns the last 10 snapshots for timeline comparison.
 */
aiRouter.get('/history', checkAccess, async (req, res, next) => {
  try {
    const rows = await getSnapshotHistory(Number(req.query.limit) || 10)
    res.json(rows)
  } catch (err) {
    next(err)
  }
})

