import { config } from './config/env'
import { createAiClient } from './integrations/ai-client'
import { attachmentRepository } from './repositories/attachment-repository'
import { healthRepository } from './repositories/health-repository'
import { replyRepository } from './repositories/reply-repository'
import { statsRepository } from './repositories/stats-repository'
import { ticketRepository } from './repositories/ticket-repository'
import { userRepository } from './repositories/user-repository'
import { AttachmentService } from './services/attachment-service'
import { AuthService } from './services/auth-service'
import { Services } from './services/container'
import { HealthService } from './services/health-service'
import { ReplySuggestionService } from './services/reply-suggestion-service'
import { StatsService } from './services/stats-service'
import { TicketService } from './services/ticket-service'
import { TriageService } from './services/triage-service'

// Raiz de composição: o único lugar que liga repositórios, integrações e serviços.
const ai = createAiClient({ mode: config.aiMode, openaiApiKey: config.openaiApiKey })

export function buildServices(): Services {
  const tickets = new TicketService(ticketRepository, replyRepository)
  return {
    auth: new AuthService(userRepository),
    tickets,
    attachments: new AttachmentService(attachmentRepository, tickets, config.uploadDir),
    suggestions: new ReplySuggestionService(tickets, userRepository, ai),
    stats: new StatsService(statsRepository),
    health: new HealthService(healthRepository),
  }
}

export function buildTriageService() {
  return new TriageService(ticketRepository, ai)
}
