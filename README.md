# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API (Express + Prisma + Postgres) e worker de triagem.
- `web/`: front (React + Vite).
- `blackbox/`: testes caixa-preta da API.
- `kit-gates/`: kit que testa os gates (ver [Gates](#gates)).
- `docs/`: arquitetura, ambiente, gates e [registro de incidentes](docs/incidentes.md).

## Como rodar

### Pré-requisitos

- Node.js 22 ou superior
- Docker (com `docker compose`) em execução
- Git

### Subir

Na raiz do repositório, a partir de um clone limpo:

```bash
npm run up
```

Um comando só: instala as dependências (`npm ci`), ativa o hook do Git, sobe o Postgres da cópia, aplica as migrations, carrega a seed e sobe API, worker de triagem e front. Pode rodar de novo sem derrubar antes: o que já está no ar é mantido e a seed não duplica nada.

Ao final, a subida informa os dados daquela cópia:

```
  API     http://localhost:4000   (saúde: /api/health)
  Front   http://localhost:5173
  Banco   postgresql://balcao:balcao@localhost:5433/balcao_def845
  Anexos  <cópia>/.balcao/uploads
  IA      modo fake
```

Se as portas padrão (4000, 5173, 5432) estiverem ocupadas, ela escolhe outras livres. Os logs ficam em `.balcao/logs/`.

### Derrubar

```bash
npm run down
```

Encerra tudo que a subida **desta cópia** iniciou (API, worker, front e o Postgres dela) e não mexe em outras cópias. Os dados são preservados; `npm run down -- --purge` apaga também o banco e os anexos.

### Duas cópias ao mesmo tempo

```bash
git worktree add ../copia-b
cd ../copia-b && npm run up
```

Cada cópia tem as suas portas, o seu Postgres e banco, a sua pasta de anexos e o seu worker; o front de cada uma fala com a API da própria cópia.

### Gates

```bash
npm run gates                    # todas as regras
npm run gates -- --only G1,G2    # só algumas
```

Rodam todas as verificações sem parar na primeira falha e terminam com uma linha por violação (`ID arquivo detalhe`). Saem com código diferente de zero se algo falhar. O hook de pre-commit roda os gates antes de cada commit e bloqueia se falharem; ele fica ativo depois do `npm run up`.

### Testes

- Unitários (sem banco): `cd api && npm test`.
- Integração (usa o banco `_test` que o `npm run up` cria): `cd api && npm run test:integration`.
- Caixa-preta, com a cópia no ar: `cd blackbox && npm ci && API_URL=<endereço da API> npm test`.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

A IA roda em modo fake por padrão (`AI_MODE=fake` em `api/.env`): classifica por palavras-chave e não precisa de chave. Para usar a OpenAI, edite `AI_MODE=openai` e `OPENAI_API_KEY` em `api/.env` (a subida preserva essas chaves).

## Gates

| Regra | O que barra | Ferramenta |
|---|---|---|
| G1 | erro de tipo em `api/` e `web/` | `tsc --noEmit` |
| G2 | lint com erro ou warning (variável/import sem uso, `any` explícito) | ESLint + typescript-eslint |
| G3 | teste unitário da API falhando | Vitest |
| G4 | `api/src/http/` importando `@prisma/client` ou `api/src/repositories/` | dependency-cruiser |
| G5 | `process.env` fora de `api/src/config/`, `import.meta.env` fora de `web/src/config/` | ESLint (`no-restricted-syntax`) |
| G6 | `api/src/services/` importando `express`, `multer` ou `api/src/http/` (inclusive só tipo) | dependency-cruiser |
| G7 | `openai` fora de `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` importando arquivos de `api/` (inclusive só tipo) | dependency-cruiser |
| G9 | import circular em `api/src/` ou `web/src/` | dependency-cruiser |
| G10 | arquivo, export ou dependência sem uso em `api/` e `web/` | knip |
| G11 (própria) | comentário de supressão: `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` | varredura em `scripts/gates.mjs` |
| G12 (própria) | endereço fixo (`localhost:porta`, `/tmp/`, `postgres://`) fora de `config/` | varredura em `scripts/gates.mjs` |
| G13 (própria) | `AGENTS.md` com mais de 60 linhas ou citando comando/caminho que não existe | varredura em `scripts/gates.mjs` |

Cada regra própria tem a motivação em [docs/gates.md](docs/gates.md) e um exemplo de violação versionado em `gates/exemplos/`. Para aplicar um exemplo (ele planta a violação, roda os gates, mostra a lista e desfaz):

```bash
npm run gates:exemplo -- G11
npm run gates:exemplo -- G12
npm run gates:exemplo -- G13
```

Para testar os próprios gates: `bash kit-gates/verificar.sh . "npm run gates"` (kit do enunciado) e `node scripts/testar-gates.mjs` (55 variações além do kit).

## Decisões

**Como as cópias foram isoladas.** Cada cópia deriva uma identidade do caminho dela (`scripts/lib/instance.mjs`). Ela tem o seu container Postgres (projeto Docker próprio, volume e porta próprios) com um banco `balcao_<hash>`, a sua pasta de anexos (`.balcao/uploads`), as suas portas (preferindo as históricas, senão a próxima livre) e os seus processos. A API aceita só o CORS do front da cópia (`WEB_ORIGIN`) e o front recebe `VITE_API_URL` da própria cópia. Os endereços que estavam fixos no código (3 vezes `localhost:4000` no front, CORS em `localhost:5173`, anexos em `/tmp/balcao/uploads`, porta 5173 no Vite, `5432` no compose) agora vêm de configuração, e a G12 impede que voltem. Detalhes em [docs/ambiente.md](docs/ambiente.md).

**Como as violações existentes foram corrigidas** (nenhuma foi escondida: sem supressão e sem arquivo fora da verificação). Detalhes em [docs/arquitetura.md](docs/arquitetura.md).
- G4: `stats` e `health` consultavam o Prisma direto na rota; as rotas agora são fábricas que recebem os serviços (`StatsService`, `HealthService`, `ReplySuggestionService`) montados em `api/src/composition.ts`.
- G6: os serviços lançavam `HttpError` e recebiam o `Request` do Express; agora lançam `AppError` (o status sai de uma tabela na camada http) e o upload recebe usuário, id e arquivo.
- G7: a rota de sugestão chamava o `openai` direto; foi para o `AiClient` em `integrations/`.
- G5: o worker, o JWT, o CORS, a pasta de anexos e o modo de IA liam `process.env`; tudo passou por `api/src/config/env.ts`. No front, `web/src/config/env.ts`.
- G8: o front importava tipos de `api/`; os tipos foram repetidos em `web/src/api/tickets.ts`.
- G9: `ticket-service` e `notification-service` se importavam em ciclo.
- G10: removidos `api/src/utils/legacy-sla.ts`, `lodash` e `axios` (sem uso), `formatCurrency` e exports mortos.
- G1/G2: os `any` e os parâmetros e `catch` sem uso foram tipados ou removidos.
- A seed virou idempotente (`upsert` por e-mail e ids fixos), e a subida a roda toda vez.

**O que mudou na documentação para agentes.** O `CLAUDE.md` antigo mandava rodar `npm run migrate` (não existia), citava pastas que não existiam (`src/controllers`, `src/app.ts`, `tests/`) e dava ordens que quebram o harness (usar `any`, fixar portas, `kill -9`). Ele agora só aponta para o [AGENTS.md](AGENTS.md), um índice de no máximo 60 linhas (comandos, contas da seed, regras de camada e onde está o detalhe). A G13 confere que todo comando e caminho citado existe. O detalhe fica em `docs/`.

## Registro de incidentes

Os erros de agente que viraram mudança no harness estão em [docs/incidentes.md](docs/incidentes.md).

## Problemas comuns

- **"O Docker não está respondendo"**: abra o Docker Desktop (ou inicie o serviço do Docker) e rode `npm run up` de novo.
- **Chamado fica "Em triagem" para sempre**: o worker caiu. Rode `npm run up` de novo; os logs estão em `.balcao/logs/worker.log`.
- **Erro de CORS no navegador**: abra o front exatamente no endereço que o `npm run up` informou (`localhost`, não `127.0.0.1`).
- **Tela em branco ou login estranho**: limpe o `localStorage` do navegador e entre de novo.
- **Quero recomeçar do zero**: `npm run down -- --purge` e depois `npm run up`.
