# Arquitetura da API e do front

```
api/src/
  main.ts            entrada da API: cria o app com os serviços e escuta a porta da config
  composition.ts     raiz de composição: liga repositórios, integrações e serviços
  config/env.ts      único lugar que lê process.env (G5)
  domain/            tipos e erros de negócio (AppError). Não conhece HTTP, Prisma nem Express
  http/              app Express, rotas, middlewares e tradução de erro em status
  services/          regras de negócio, com testes (.test.ts) ao lado
  repositories/      único lugar com Prisma
  integrations/      cliente de IA (fake e openai): único lugar com o pacote openai (G7)
  jobs/triage-worker.ts  entrada do worker; usa TriageService
web/src/
  main.tsx, pages/, components/, api/ (fetch), utils/, config/env.ts (único import.meta.env)
```

## Fluxo de uma requisição

`rota (http/routes)` -> `serviço (services)` -> `repositório (repositories)` -> Postgres.
A rota valida a forma da requisição e devolve JSON; a regra está no serviço; o banco só no repositório.

## Por que é assim (e qual gate protege)

- **http sem repositório nem Prisma (G4).** Antes, `stats.ts` e `health.ts` consultavam o banco direto. Agora passam por `StatsService` e `HealthService`. `http/app.ts` recebe `Services` pronto (`createApp(services)`), então nem sabe que repositórios existem.
- **services sem Express nem http (G6).** Antes o serviço lançava `HttpError` (que mora no http) e recebia o `Request` do Express. Agora lança `AppError(code, mensagem)` e recebe `(user, ticketId, file)`. O status HTTP de cada código fica numa tabela em `api/src/http/errors.ts`; os status e códigos que a API devolve não mudaram.
- **openai só em integrations (G7).** `AiClient` (`classify`, `suggestReply`) esconde o modo fake e o openai; a rota de sugestão agora usa `ReplySuggestionService`.
- **process.env só em config (G5).** `api/src/config/env.ts` exporta `config`; o worker, a API, o JWT e o CORS leem dali.
- **web sem api (G8).** Os tipos de chamado foram repetidos em `web/src/api/tickets.ts`.
- **Sem ciclos (G9).** `notification-service` e `ticket-service` se importavam; `formatTicketRef` foi para o `notification-service`.
- **Sem código morto (G10).** Saíram `api/src/utils/legacy-sla.ts`, `lodash` (API), `axios` (front), `formatCurrency` e exports que ninguém usava.

## Como adicionar uma rota

1. Regra de negócio em `api/src/services/<recurso>-service.ts`, com `<recurso>-service.test.ts` ao lado.
2. Se precisar de dados novos, método no repositório em `api/src/repositories/`.
3. Registre o serviço em `api/src/services/container.ts` (`Services`) e em `api/src/composition.ts`.
4. Rota em `api/src/http/routes/<recurso>.ts` (uma fábrica `xxxRoutes(services)`) e registro em `api/src/http/app.ts`.
5. Rode `npm run gates` e a caixa-preta.
