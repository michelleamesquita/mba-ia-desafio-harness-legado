import { Router } from 'express'
import { Services } from '../../services/container'
import { requireAuth, requireRole } from '../middlewares/auth'

export function statsRoutes(services: Services) {
  const router = Router()

  router.get('/', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      res.json(await services.stats.summary())
    } catch (err) {
      next(err)
    }
  })

  return router
}
