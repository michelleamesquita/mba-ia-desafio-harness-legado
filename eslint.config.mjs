// G2 (lint) e G5 (leitura de ambiente). Usado só por `npm run gates`; ver scripts/gates.mjs.
// Nenhum arquivo de api/src ou web/src fica fora: as únicas exceções são as pastas config/ na regra G5.
import js from '@eslint/js'
import tseslint from 'typescript-eslint'

const G5_API = [
  "MemberExpression[object.name='process'][property.name='env']",
  "MemberExpression[object.name='process'][computed=true][property.value='env']",
  "MemberExpression[object.property.name='process'][property.name='env']",
  "MemberExpression[object.callee.name='require'][property.name='env']",
  "VariableDeclarator[init.name='process'] > ObjectPattern > Property[key.name='env']",
  "VariableDeclarator[init.name='process'] > ObjectPattern > Property[key.value='env']",
  "ImportDeclaration[source.value=/^(node:)?process$/] > ImportSpecifier[imported.name='env']",
].map((selector) => ({
  selector,
  message: 'G5: process.env só pode ser lido em api/src/config/. Leia a configuração de lá.',
}))

const G5_WEB = [
  {
    selector: "MetaProperty[meta.name='import'][property.name='meta']",
    message: 'G5: import.meta.env só pode ser lido em web/src/config/. Leia a configuração de lá.',
  },
]

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/.balcao/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['api/**/*.{ts,mts}', 'web/**/*.{ts,tsx,mts}'],
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'all' }],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true, 'ts-check': false },
      ],
    },
  },
  { files: ['api/src/**/*.ts'], rules: { 'no-restricted-syntax': ['error', ...G5_API] } },
  { files: ['web/src/**/*.{ts,tsx}'], rules: { 'no-restricted-syntax': ['error', ...G5_WEB] } },
  { files: ['api/src/config/**', 'web/src/config/**'], rules: { 'no-restricted-syntax': 'off' } },
)
