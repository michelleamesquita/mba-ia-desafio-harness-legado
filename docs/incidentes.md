# Registro de incidentes

Cada erro real (de agente ou de ambiente) que apareceu neste projeto, a causa e a mudança no harness que impede a repetição. O hash é do commit que trouxe a mudança.

## 1. O `CLAUDE.md` antigo mandava rodar comandos e abrir pastas que não existem

- **O que aconteceu:** o `CLAUDE.md` original mandava rodar `npm run migrate` e dizia que as rotas ficam em `api/src/controllers/`, com `app.ts`, `middlewares/` e `tests/`. Nenhum desses caminhos nem o script existia. Um agente que seguisse o texto falharia ou criaria pastas paralelas à arquitetura real.
- **Causa:** documentação escrita à mão, sem nada que a conferisse contra o repositório.
- **Mudança no harness:** `CLAUDE.md` passou a apontar só para o `AGENTS.md`, e o gate G13 verifica a cada commit que todo `npm run X` e todo caminho citado no `AGENTS.md` existem, além do limite de 60 linhas. O exemplo de violação está em `gates/exemplos/G13-doc-mente`.
- **Commit:** `1593c01`

## 2. A seed falhava na segunda execução

- **O que aconteceu:** rodar a seed num banco que já tinha dados terminava em `Unique constraint failed on the fields: (email)`. O `CLAUDE.md` antigo tratava isso com "nunca rode a seed duas vezes" e `docker compose down -v`, o que apaga o banco inteiro.
- **Causa:** a seed usava `create` e gerava ids novos a cada execução.
- **Mudança no harness:** a seed virou `upsert` por e-mail e com ids fixos nos chamados (`5db47f7`). O `npm run up` roda a seed em toda subida, então a idempotência é exercitada o tempo todo. Quem subir uma cópia de novo não perde nem duplica dados.
- **Commit:** `a35d076` (a seed idempotente em si está em `5db47f7`)

## 3. `npm install` e `npm uninstall` reescreveram o `package-lock.json`

- **O que aconteceu:** ao remover o `lodash`, o `npm uninstall` mexeu em metadados de outros pacotes do lockfile (`"peer": true`), gerando um diff enorme e sem relação com a tarefa. O mesmo risco existe em qualquer `npm install`.
- **Causa:** o npm recalcula o lockfile inteiro quando instala ou remove pacotes.
- **Mudança no harness:** o `AGENTS.md` passou a mandar usar só `npm ci` (que instala exatamente o lockfile) e a editar o lock apenas com deleções quando for preciso remover dependência. O `npm run up` instala com `npm ci`, nunca com `npm install`. O G10 (knip) acusa a dependência que ficar sem uso, para o agente saber quando remover.
- **Commit:** `d9fa7e3`

## 4. Variáveis do shell vazaram para a API de outra cópia

- **O que aconteceu:** um `DATABASE_URL` e um `DB_PORT` exportados no terminal (de uma cópia anterior) foram herdados pela API recém-subida. Ela conectou na porta do outro banco e o `up` falhou na espera do `/api/health`. Com duas cópias ao mesmo tempo, o pior caso seria uma cópia gravando no banco da outra sem erro nenhum.
- **Causa:** `process.env` do shell tem precedência sobre o `api/.env`, e o `up` passava o ambiente do shell adiante.
- **Mudança no harness:** o `up` apaga do ambiente as variáveis que pertencem à cópia (`DATABASE_URL`, `PORT`, `DB_PORT`, `DB_NAME`, `UPLOAD_DIR`, `WEB_ORIGIN`, `WEB_PORT`, `VITE_API_URL`) antes de qualquer coisa e entrega aos processos um ambiente explícito, montado a partir do `.env` da própria cópia.
- **Commit:** `62ff56d`

## 5. O G12 barrou um endereço fixo no meu próprio teste

- **O que aconteceu:** ao escrever o teste do `attachment-service`, usei `/tmp/balcao-teste-nao-usado` como pasta de anexos. O G12 (sem endereço fixo fora de `config/`) acusou o caminho absoluto.
- **Causa:** o agente tratou o teste como se pudesse ter caminho absoluto. Era exatamente o tipo de valor que faria duas cópias dividirem a mesma pasta de anexos.
- **Mudança no harness:** nenhuma regra nova foi necessária; a regra funcionou. A G12 varre também os arquivos de teste e reconhece caminhos iniciados em `/tmp/` (o exemplo de violação está em `gates/exemplos/G12-endereco-fixo`). A pasta usada no teste passou a ser relativa e injetada pelo construtor.
- **Commit:** `0b51160`

## 6. O Docker trocou de daemon no meio da sessão e o `down` derrubou o lugar errado

- **O que aconteceu:** a máquina tem dois daemons (Colima e Docker Desktop). O contexto padrão do Docker mudou entre o `up` e o `down`. O `npm run down` falou com o daemon errado, não encontrou nada, e mesmo assim imprimiu "Postgres derrubado". O container da cópia seguiu rodando no outro daemon, sem ninguém perceber.
- **Causa:** o `down` usava o contexto atual do Docker e nunca conferia se havia container a derrubar.
- **Mudança no harness:** o `up` grava em `.balcao/state.json` o contexto do Docker que usou (e prefere o mesmo na subida seguinte). O `down` volta a esse contexto e só diz "derrubado" se havia container e ele sumiu. Caso contrário avisa que não havia container, ou que não conseguiu derrubar.
- **Commit:** `d13e63f`
