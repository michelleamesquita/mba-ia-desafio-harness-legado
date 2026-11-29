import { describe, expect, it } from 'vitest'
import { ReplySuggestionService } from './reply-suggestion-service'
import { TicketService } from './ticket-service'
import { AppError } from '../domain/errors'
import { CurrentUser, Ticket, User } from '../domain/ticket'
import { createAiClient } from '../integrations/ai-client'
import { UserRepository } from '../repositories/user-repository'

const ticket = { id: 't1', title: 'Erro no login', description: 'Não consigo entrar', customerId: 'c1' } as Ticket

const tickets = {
  getById: async (_user: CurrentUser, id: string) => {
    if (id !== ticket.id) throw new AppError('not_found', 'Chamado não encontrado')
    return ticket
  },
} as unknown as TicketService

function usersWith(customer: User | null): UserRepository {
  return {
    findById: async () => customer,
    findByEmail: async () => null,
    create: async () => {
      throw new Error('não usado')
    },
  }
}

const agent: CurrentUser = { id: 'a1', role: 'agent' }

describe('ReplySuggestionService', () => {
  const ai = createAiClient({ mode: 'fake' })

  it('monta a sugestão com o nome do cliente', async () => {
    const service = new ReplySuggestionService(tickets, usersWith({ name: 'Maria' } as User), ai)
    expect(await service.suggest(agent, 't1')).toBe(
      'Olá, Maria! Recebemos o seu chamado "Erro no login" e a nossa equipe já está analisando.',
    )
  })

  it('usa "cliente" quando o cadastro não existe mais', async () => {
    const service = new ReplySuggestionService(tickets, usersWith(null), ai)
    expect(await service.suggest(agent, 't1')).toContain('Olá, cliente!')
  })

  it('cliente não pede sugestão', async () => {
    const service = new ReplySuggestionService(tickets, usersWith(null), ai)
    await expect(service.suggest({ id: 'c1', role: 'customer' }, 't1')).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('chamado inexistente dá not_found', async () => {
    const service = new ReplySuggestionService(tickets, usersWith(null), ai)
    await expect(service.suggest(agent, 'nao-existe')).rejects.toMatchObject({ code: 'not_found' })
  })
})
