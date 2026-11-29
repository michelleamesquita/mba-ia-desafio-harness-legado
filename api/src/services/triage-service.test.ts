import { describe, expect, it } from 'vitest'
import { TriageService } from './triage-service'
import { Ticket } from '../domain/ticket'
import { createAiClient } from '../integrations/ai-client'
import { TicketRepository, TicketUpdate } from '../repositories/ticket-repository'

function pendingTicket(id: string, title: string, description: string): Ticket {
  return {
    id,
    title,
    description,
    status: 'open',
    category: null,
    priority: null,
    triageStatus: 'pending',
    customerId: 'c1',
    assigneeId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
}

function repositoryWith(pending: Ticket[], updates: Record<string, TicketUpdate>): TicketRepository {
  const unused = async () => {
    throw new Error('não usado')
  }
  return {
    create: unused,
    findById: unused,
    findByIdWithDetails: unused,
    list: unused,
    listPendingTriage: async () => pending,
    update: async (id, data) => {
      updates[id] = { ...updates[id], ...data }
      return { ...pending.find((t) => t.id === id)!, ...data }
    },
  }
}

describe('TriageService', () => {
  it('classifica os pendentes e marca os que falham', async () => {
    const updates: Record<string, TicketUpdate> = {}
    const logs: string[] = []
    const repo = repositoryWith(
      [
        pendingTicket('t1', 'Fatura em dobro, urgente', 'Paguei duas vezes a mesma fatura.'),
        pendingTicket('t2', 'Teste [falha-ia]', 'Qualquer descrição aqui'),
      ],
      updates,
    )
    await new TriageService(repo, createAiClient({ mode: 'fake' }), (m) => logs.push(m)).runOnce()

    expect(updates.t1).toEqual({ category: 'billing', priority: 'urgent', triageStatus: 'done' })
    expect(updates.t2).toEqual({ triageStatus: 'failed' })
    expect(logs).toEqual(['chamado t1 triado: billing/urgent', 'falha na triagem do chamado t2: classificacao falhou'])
  })
})
