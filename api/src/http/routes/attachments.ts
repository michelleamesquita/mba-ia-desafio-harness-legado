import { Router } from 'express'
import { Services } from '../../services/container'
import { asyncHandler } from '../errors'
import { AuthedRequest, requireAuth } from '../middlewares/auth'

export function attachmentRoutes(services: Services) {
  const router = Router()

  router.get(
    '/:id/download',
    requireAuth,
    asyncHandler<AuthedRequest>(async (req, res) => {
      const { attachment, filePath } = await services.attachments.getForDownload(req.user, String(req.params.id))
      const asciiName = attachment.originalName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '')
      res.setHeader('Content-Type', attachment.mimeType)
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
      )
      res.sendFile(filePath)
    }),
  )

  return router
}
