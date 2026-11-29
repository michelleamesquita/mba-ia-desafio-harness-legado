import express from 'express'
import cors from 'cors'
import { config } from '../config/env'
import { Services } from '../services/container'
import { errorHandler, notFoundHandler } from './errors'
import { attachmentRoutes } from './routes/attachments'
import { authRoutes } from './routes/auth'
import { healthRoutes } from './routes/health'
import { statsRoutes } from './routes/stats'
import { ticketRoutes } from './routes/tickets'

export function createApp(services: Services) {
  const app = express()

  app.use(cors({ origin: config.webOrigin }))
  app.use(express.json())

  app.use('/api/health', healthRoutes(services))
  app.use('/api/auth', authRoutes(services))
  app.use('/api/tickets', ticketRoutes(services))
  app.use('/api/attachments', attachmentRoutes(services))
  app.use('/api/stats', statsRoutes(services))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
