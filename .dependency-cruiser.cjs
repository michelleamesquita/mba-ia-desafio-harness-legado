// Regras de dependência entre camadas (G4, G6, G7, G8, G9). Usado por `npm run gates`.
// tsPreCompilationDeps: true faz o `import type` contar como dependência (G6 e G8 exigem isso).
const EXPRESS = '(express|multer|express-serve-static-core)'
const OPENAI = 'openai'
const PRISMA = '(@prisma|\\.prisma)'

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'G4-http-sem-repositorio-nem-prisma',
      severity: 'error',
      comment: 'api/src/http/ não importa @prisma/client nem api/src/repositories/: fala com os serviços.',
      from: { path: '^api/src/http/' },
      to: {
        path: ['^api/src/repositories/', `(^|/)node_modules/${PRISMA}/`, `^${PRISMA}(/|$)`],
      },
    },
    {
      name: 'G6-servico-sem-express-nem-http',
      severity: 'error',
      comment: 'api/src/services/ não conhece Express, multer nem api/src/http/ (nem por import de tipo).',
      from: { path: '^api/src/services/' },
      to: {
        path: [
          '^api/src/http/',
          `(^|/)node_modules/(@types/)?${EXPRESS}(/|$)`,
          `^${EXPRESS}(/|$)`,
          `^@types/${EXPRESS}(/|$)`,
        ],
      },
    },
    {
      name: 'G7-openai-so-em-integrations',
      severity: 'error',
      comment: 'O pacote openai só é importado em api/src/integrations/.',
      from: { path: '^(api|web)/src/', pathNot: '^api/src/integrations/' },
      to: { path: [`(^|/)node_modules/${OPENAI}(/|$)`, `^${OPENAI}(/|$)`] },
    },
    {
      name: 'G8-front-sem-api',
      severity: 'error',
      comment: 'web/ não importa arquivos de api/ (nem tipos): o contrato é o HTTP.',
      from: { path: '^web/' },
      to: { path: '^api/' },
    },
    {
      name: 'G9-sem-ciclos',
      severity: 'error',
      comment: 'Nenhum import circular em api/src/ nem em web/src/.',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    moduleSystems: ['es6', 'cjs'],
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.mts', '.cts', '.d.ts', '.js', '.mjs', '.cjs', '.jsx', '.json'],
    },
  },
}
