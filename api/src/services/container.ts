import { AttachmentService } from './attachment-service'
import { AuthService } from './auth-service'
import { HealthService } from './health-service'
import { ReplySuggestionService } from './reply-suggestion-service'
import { StatsService } from './stats-service'
import { TicketService } from './ticket-service'

// O que a camada http recebe pronto. Quem monta (e conhece os repositórios) é api/src/composition.ts.
export interface Services {
  auth: AuthService
  tickets: TicketService
  attachments: AttachmentService
  suggestions: ReplySuggestionService
  stats: StatsService
  health: HealthService
}
