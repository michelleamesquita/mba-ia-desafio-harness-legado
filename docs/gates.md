# Gates

`npm run gates` roda todas as verificações **sem parar na primeira falha** e termina com uma linha por violação (`ID arquivo detalhe`). Sai com código 1 se qualquer regra falhar. `npm run gates -- --only G1,G2` roda só algumas. O hook de pre-commit (`.githooks/pre-commit`) roda tudo isso, tipos e lint inclusos.

| Regra | O que barra | Ferramenta | Configuração |
|---|---|---|---|
| G1 | erro de tipo em `api/` e `web/` | `tsc --noEmit` | `api/tsconfig.json`, `web/tsconfig.json` |
| G2 | lint com erro ou warning: variável/import sem uso, `any` explícito | ESLint + typescript-eslint | `eslint.config.mjs` |
| G3 | teste unitário da API falhando (`api/src/**/*.test.ts`) | Vitest | `api/vitest.config.mts` |
| G4 | `api/src/http/` importando `@prisma/client` ou `api/src/repositories/` | dependency-cruiser | `.dependency-cruiser.cjs` |
| G5 | `process.env` fora de `api/src/config/`; `import.meta.env` fora de `web/src/config/` | ESLint (`no-restricted-syntax`) | `eslint.config.mjs` |
| G6 | `api/src/services/` importando `express`, `multer` ou `api/src/http/` (inclusive só tipo) | dependency-cruiser | `.dependency-cruiser.cjs` |
| G7 | pacote `openai` fora de `api/src/integrations/` | dependency-cruiser | `.dependency-cruiser.cjs` |
| G8 | `web/` importando arquivos de `api/` (inclusive só tipo) | dependency-cruiser | `.dependency-cruiser.cjs` |
| G9 | import circular em `api/src/` ou `web/src/` | dependency-cruiser | `.dependency-cruiser.cjs` |
| G10 | arquivo, export (inclusive tipo) ou dependência sem uso em `api/` e `web/` | knip | `api/knip.json`, `web/knip.json` |
| G11 | comentário de supressão (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) | varredura de texto | `scripts/gates.mjs` |
| G12 | endereço fixo (`http://localhost`, `127.0.0.1:porta`, `/tmp/`, `postgres://`, `.listen(4000)`) fora de `config/` | varredura de texto | `scripts/gates.mjs` |
| G13 | `AGENTS.md` com mais de 60 linhas, comando `npm` ou caminho citado que não existe, `CLAUDE.md` sem apontar para ele | varredura de texto | `scripts/gates.mjs` |

Nada é escondido: o ESLint roda com `noInlineConfig` (comentário de supressão não vale), nenhum arquivo de `api/src` ou `web/src` fica fora de verificação e as únicas exceções são as pastas `config/` na G5 e na G12, que são a definição das regras.

Detalhes que importam:

- `import type` conta como dependência (G6 e G8): o dependency-cruiser roda com `tsPreCompilationDeps: true`. `require()` e `import()` dinâmico também são vistos.
- Dependência sem uso (G10) é lida do `package.json`, então vale mesmo sem `npm install` da dependência nova.
- Se uma ferramenta não conseguir rodar, isso vira violação da regra dela. Gate que não roda não passa.

## Regras próprias

Cada regra própria nasceu de algo que o Balcão mostrou. O exemplo de violação fica em `gates/exemplos/<regra>/` (mesmo formato do `kit-gates/`: arquivos `.modelo` que viram código só durante o teste).

### G11: sem supressão de erro

**Motivação.** O `CLAUDE.md` antigo mandava "usar `any` para não travar a entrega", e o código tinha 32 linhas com `any` espalhadas. Quem tem permissão para calar o compilador ou o lint acaba calando. Sem comentário de supressão, o gate de tipos e o de lint precisam ser satisfeitos de verdade.
**Exemplo.** `gates/exemplos/G11-supressao/`: um serviço com `// @ts-ignore` em cima de um erro de tipo.
**Aplicar.** `npm run gates:exemplo -- G11`.

### G12: sem endereço fixo fora de `config/`

**Motivação.** Foi o que impediu duas cópias de subirem juntas: `http://localhost:4000` repetido em três lugares do front, CORS fixo em `localhost:5173` na API, anexos em `/tmp/balcao/uploads`, porta 5173 no Vite. Cada endereço fixo é um conflito esperando uma segunda cópia.
**Exemplo.** `gates/exemplos/G12-endereco-fixo/`: um arquivo do front com `http://localhost:4000/api` escrito no código.
**Aplicar.** `npm run gates:exemplo -- G12`.

### G13: a documentação para agentes não mente

**Motivação.** O `CLAUDE.md` antigo mandava rodar `npm run migrate` (não existia) e citava `src/controllers/`, `src/app.ts` e `tests/` (nenhum existia). O agente obedeceu e perdeu tempo. Agora o `AGENTS.md` tem teto de 60 linhas e o gate confere que cada `npm run` citado existe nos `package.json` e que cada caminho citado existe no disco.
**Exemplo.** `gates/exemplos/G13-doc-mente/`: um `api/AGENTS.md` que cita um script e um arquivo inexistentes.
**Aplicar.** `npm run gates:exemplo -- G13`.

## Testando os próprios gates

- `bash kit-gates/verificar.sh . "npm run gates"`: o kit do enunciado (19 violações, uma de cada vez).
- `node scripts/testar-gates.mjs`: 55 variações além do kit (`require`, `import()`, reexport de tipo, desestruturação de `process.env`, ciclo só de tipo, dependência em `devDependencies`...). Rode sempre que mexer na configuração de uma ferramenta: uma opção errada pode desligar uma regra sem aviso.
