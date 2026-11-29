import { Router } from 'express'
import multer from 'multer'
import { Reply, Ticket } from '../../domain/ticket'
import { Services } from '../../services/container'
import { asyncHandler } from '../errors'
import { AuthedRequest, requireAuth } from '../middlewares/auth'

const upload = multer({ storage: multer.memoryStorage() })

function toTicketJson(t: Ticket) {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    category: t.category,
    priority: t.priority,
    triageStatus: t.triageStatus,
    customerId: t.customerId,
    assigneeId: t.assigneeId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }
}

function toReplyJson(r: Reply) {
  return {
    id: r.id,
    ticketId: r.ticketId,
    authorId: r.authorId,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    author: r.author,
  }
}

export function ticketRoutes(services: Services) {
  const router = Router()

  router.use(requireAuth)

  router.get(
    '/',
    asyncHandler<AuthedRequest>(async (req, res) => {
      const query = req.query as { status?: string; page?: string }
      const result = await services.tickets.list(req.user, query)
      res.json({ ...result, items: result.items.map(toTicketJson) })
    }),
  )

  router.post(
    '/',
    asyncHandler<AuthedRequest>(async (req, res) => {
      const ticket = await services.tickets.create(req.user, req.body)
      res.status(201).json(toTicketJson(ticket))
    }),
  )

  router.get(
    '/:id',
    asyncHandler<AuthedRequest>(async (req, res) => {
      const ticket = await services.tickets.getDetails(req.user, String(req.params.id))
      res.json({
        ...toTicketJson(ticket),
        replies: ticket.replies.map(toReplyJson),
        attachments: ticket.attachments,
      })
    }),
  )

  router.post(
    '/:id/assign',
    asyncHandler<AuthedRequest>(async (req, res) => {
      const ticket = await services.tickets.assign(req.user, String(req.params.id))
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/resolve',
    asyncHandler<AuthedRequest>(async (req, res) => {
      const ticket = await services.tickets.resolve(req.user, String(req.params.id))
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/replies',
    asyncHandler<AuthedRequest>(async (req, res) => {
      const reply = await services.tickets.addReply(req.user, String(req.params.id), req.body)
      res.status(201).json(toReplyJson(reply))
    }),
  )

  router.post(
    '/:id/attachments',
    upload.single('file'),
    asyncHandler<AuthedRequest>(async (req, res) => {
      const attachment = await services.attachments.upload(req.user, String(req.params.id), req.file)
      res.status(201).json(attachment)
    }),
  )

  router.post(
    '/:id/suggest-reply',
    asyncHandler<AuthedRequest>(async (req, res) => {
      const suggestion = await services.suggestions.suggest(req.user, String(req.params.id))
      res.json({ suggestion })
    }),
  )

  return router
}
