# AGENTS.md

O Balcão é a central de chamados: o cliente abre um chamado, o worker o classifica com IA, o atendente responde e o admin vê as estatísticas. Este arquivo é só o índice; o detalhe está em `docs/`.

## Comandos (sempre na raiz do repositório)
- Subir tudo (dependências, hook, Postgres, migrations, seed, API, worker, front): `npm run up`. Pode repetir. Informa API, front, banco e pasta de anexos desta cópia.
- Derrubar só esta cópia: `npm run down` (`npm run down -- --purge` apaga também banco e anexos).
- Gates (G1 a G13, nunca param na primeira falha): `npm run gates`. Só algumas: `npm run gates -- --only G1,G2`.
- Exemplo de violação de regra própria: `npm run gates:exemplo -- G11` (também G12 e G13).
- Testes da API: `npm test` dentro de `api/`. Caixa-preta: `API_URL=<endereço da API da cópia> npm test` dentro de `blackbox/`.
- Instalar dependências: só `npm ci` (nunca `npm install` nem `npm uninstall`: reescrevem o lockfile). O `npm run up` já faz isso.
- O hook de pre-commit roda os gates (tipos e lint inclusos) e é ativado pelo `npm run up`. Nunca use `--no-verify`.

## Cada cópia é isolada
Cada clone ou worktree tem as suas portas, o seu Postgres, os seus anexos e o seu worker. O estado fica em `.balcao/`, que o Git ignora.
Nunca fixe porta, URL ou caminho no código: leia da configuração (G5 e G12). Detalhe: `docs/ambiente.md`.

## Contas da seed
| papel | e-mail | senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Regras de camada (detalhe em `docs/arquitetura.md`)
- `api/src/http/` só chama serviços. Nunca importa `@prisma/client` nem `api/src/repositories/` (G4).
- `api/src/services/` guarda a regra de negócio. Nunca importa `express`, `multer` nem `api/src/http/`, nem só como tipo (G6). Erro de negócio: `AppError` em `api/src/domain/errors.ts`.
- Prisma só em `api/src/repositories/`. O pacote `openai` só em `api/src/integrations/` (G7).
- `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` (G5).
- `api/src/composition.ts` liga repositórios e serviços; `api/src/http/app.ts` recebe os serviços prontos.
- Rota nova: arquivo em `api/src/http/routes/` e registro em `api/src/http/app.ts`. Todo serviço novo ganha `.test.ts` ao lado.
- `web/` nunca importa de `api/` (G8): repita o tipo em `web/src/api/`. O contrato é o HTTP.
- Sem import circular (G9), sem código morto (G10), sem `any`, sem `@ts-ignore` nem `eslint-disable` (G2, G11).

## Quando algo falhar
- Os gates terminam com uma linha por violação: `ID arquivo detalhe`. Corrija pela lista; as regras estão em `docs/gates.md`.
- Chamado parado em "Em triagem": o worker caiu; rode `npm run up` de novo. Logs em `.balcao/logs/`.
- A API não pode mudar: rotas, corpos, status e códigos de erro valem o que a suíte de `blackbox/` diz.
- Erro seu virou lição: registre em `docs/incidentes.md` com a mudança no harness e o hash do commit.
