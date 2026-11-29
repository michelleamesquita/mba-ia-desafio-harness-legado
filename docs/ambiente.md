# Ambiente: como cada cópia é isolada

Uma "cópia" é um clone ou uma worktree (`git worktree add ../copia-b`). Tudo que é dela vem de `scripts/lib/instance.mjs`.

## O que é próprio de cada cópia

| Recurso | Como fica isolado |
|---|---|
| Identidade | `sha1` do caminho absoluto da cópia (6 caracteres) vira o sufixo: projeto Docker `balcao-<pasta>-<hash>` e banco `balcao_<hash>`. |
| Portas | Cada cópia prefere as históricas (API 4000, front 5173, Postgres 5432). Se estiverem ocupadas, usa a próxima livre. A 3000 nunca é usada. As escolhidas ficam em `.balcao/state.json` e são reaproveitadas. |
| Banco | Um container Postgres por cópia (projeto Docker próprio, volume próprio, porta própria), com o banco `balcao_<hash>` e outro `balcao_<hash>_test` para os testes de integração. |
| Anexos | `<cópia>/.balcao/uploads`, passado à API como `UPLOAD_DIR`. |
| Worker | Processo próprio, apontando para o banco da cópia. |
| Front | O Vite sobe na porta da cópia com `VITE_API_URL` apontando para a API da cópia. |
| CORS | A API aceita só `WEB_ORIGIN`, o endereço do front da cópia. |

O `api/.env` é gerado a cada `npm run up` a partir de `api/.env.example`; só `JWT_SECRET`, `AI_MODE`, `OPENAI_API_KEY` e `TRIAGE_INTERVAL_MS` são preservados se você os editar. A IA fica em modo `fake` por padrão.

## Subida (`npm run up`)

1. `npm ci` onde o `node_modules` falta ou está mais velho que o lockfile (raiz, `api/`, `web/`).
2. Ativa o hook: `git config core.hooksPath .githooks`.
3. Escolhe as portas e escreve `api/.env`.
4. `docker compose up -d --wait` para o Postgres da cópia.
5. `prisma generate`, `prisma migrate deploy` e a seed (idempotente) no banco da cópia e no `_test`.
6. Sobe API, worker e front como processos soltos (grupo de processos próprio, log em `.balcao/logs/`) e espera a API responder em `/api/health` e o front em `/`.
7. Imprime endereços, banco, anexos e contas da seed.

Rodar de novo é seguro: processos que já estão no ar são mantidos, a seed usa `upsert` com ids fixos.

## Descida (`npm run down`)

Encerra o grupo de processos de API, worker e front (só se o pid ainda for desta cópia) e roda `docker compose down` no projeto da cópia. Não toca em outras cópias. `npm run down -- --purge` também apaga o volume do banco e `.balcao/`.

## Se algo der errado

- "O Docker não está respondendo": abra o Docker Desktop (macOS) ou inicie o serviço (Linux).
- API ou front não sobe: veja `.balcao/logs/api.log`, `.balcao/logs/worker.log` e `.balcao/logs/web.log`.
- Recomeçar do zero: `npm run down -- --purge` e depois `npm run up`.
