import { PrismaClient, Role } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

// A seed pode rodar quantas vezes for preciso: usuários são achados pelo e-mail e os chamados
// de exemplo têm id fixo, então uma segunda execução não duplica nem quebra nada.
const TICKET_IDS = {
  boleto: '00000000-0000-4000-8000-000000000001',
  perfil: '00000000-0000-4000-8000-000000000002',
  senha: '00000000-0000-4000-8000-000000000003',
}

async function upsertUser(name: string, email: string, password: string, role: Role) {
  const passwordHash = await bcrypt.hash(password, 10)
  return prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, role },
    create: { name, email, passwordHash, role },
  })
}

async function main() {
  const admin = await upsertUser('Admin', 'admin@balcao.dev', 'Admin@123', 'admin')
  const agent = await upsertUser('Ana Atendente', 'agente@balcao.dev', 'Agente@123', 'agent')
  const customer = await upsertUser('Carlos Cliente', 'cliente@balcao.dev', 'Cliente@123', 'customer')

  await prisma.ticket.upsert({
    where: { id: TICKET_IDS.boleto },
    update: {},
    create: {
      id: TICKET_IDS.boleto,
      title: 'Não consigo emitir a segunda via do boleto',
      description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
      customerId: customer.id,
    },
  })

  await prisma.ticket.upsert({
    where: { id: TICKET_IDS.perfil },
    update: {},
    create: {
      id: TICKET_IDS.perfil,
      title: 'Erro ao salvar o perfil',
      description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
      status: 'in_progress',
      category: 'technical',
      priority: 'medium',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
      },
    },
  })

  await prisma.ticket.upsert({
    where: { id: TICKET_IDS.senha },
    update: {},
    create: {
      id: TICKET_IDS.senha,
      title: 'Dúvida sobre troca de senha',
      description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
      status: 'resolved',
      category: 'account',
      priority: 'low',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [
          { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
          { authorId: customer.id, body: 'Obrigado!' },
        ],
      },
    },
  })

  console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
