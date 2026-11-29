import { Router } from 'express'
import { Services } from '../../services/container'

export function healthRoutes(services: Services) {
  const router = Router()

  router.get('/', async (_req, res) => {
    try {
      await services.health.checkDatabase()
      res.json({ status: 'ok', db: 'ok' })
    } catch (err) {
      console.log('health: banco fora', err)
      res.status(503).json({ error: 'db_unavailable', message: 'Banco de dados não responde' })
    }
  })

  return router
}
