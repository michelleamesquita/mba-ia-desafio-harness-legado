import { execSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { fileURLToPath } from 'node:url'
const ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const cases = [
  // G1
  { id: 'G1', name: 'g1 web tipo', files: { 'web/src/zz-tipo.ts': "export const total: number = 'muitos'\n" } },
  { id: 'G1', name: 'g1 api test tipo', files: { 'api/src/services/zz-tipo.test.ts': "import { it } from 'vitest'\nit('x', () => { const n: number = 'a'; console.log(n) })\n" } },
  // G2
  { id: 'G2', name: 'g2 param sem uso', files: { 'api/src/services/zz-p.ts': 'export function f(a: number, b: number): number {\n  return a\n}\n' } },
  { id: 'G2', name: 'g2 as any', files: { 'api/src/services/zz-any.ts': 'export const v = (JSON.parse("1") as any).x\n' } },
  { id: 'G2', name: 'g2 any[] web', files: { 'web/src/zz-any.ts': 'export const lista: any[] = []\n' } },
  { id: 'G2', name: 'g2 var sem uso tsx', files: { 'web/src/zz-v.tsx': 'export default function C() {\n  const sobra = 1\n  return <p>oi</p>\n}\n' } },
  { id: 'G2', name: 'g2 import sem uso web', files: { 'web/src/zz-i.ts': "import { useState } from 'react'\nexport const x = 1\n" } },
  // G3
  { id: 'G3', name: 'g3 falha no import', files: { 'api/src/services/zz-quebra.test.ts': "import { it } from 'vitest'\nimport './nao-existe-zz'\nit('x', () => {})\n" } },
  { id: 'G3', name: 'g3 expect falha', files: { 'api/src/domain/zz-dom.test.ts': "import { expect, it } from 'vitest'\nit('x', () => { expect(1).toBe(2) })\n" } },
  // G4
  { id: 'G4', name: 'g4 import type prisma', files: { 'api/src/http/zz-p.ts': "import type { Ticket } from '@prisma/client'\nexport type T = Ticket\n" } },
  { id: 'G4', name: 'g4 require repo', files: { 'api/src/http/zz-r.ts': "export const repo = require('../repositories/user-repository')\n" } },
  { id: 'G4', name: 'g4 import dinamico', files: { 'api/src/http/middlewares/zz-d.ts': "export const load = () => import('../../repositories/prisma')\n" } },
  { id: 'G4', name: 'g4 reexport', files: { 'api/src/http/routes/zz-e.ts': "export * from '../../repositories/user-repository'\n" } },
  { id: 'G4', name: 'g4 prisma runtime', files: { 'api/src/http/zz-rt.ts': "import { PrismaClient } from '@prisma/client'\nexport const p = new PrismaClient()\n" } },
  // G5
  { id: 'G5', name: 'g5 colchete', files: { 'api/src/jobs/zz-e.ts': "export const x = process.env['FOO']\n" } },
  { id: 'G5', name: 'g5 destructuring', files: { 'api/src/services/zz-d.ts': 'const { PORT } = process.env\nexport const p = PORT\n' } },
  { id: 'G5', name: 'g5 alias', files: { 'api/src/domain/zz-a.ts': 'const e = process.env\nexport const x = e.A\n' } },
  { id: 'G5', name: 'g5 globalThis', files: { 'api/src/utils-zz.ts': 'export const x = globalThis.process.env.A\n' } },
  { id: 'G5', name: 'g5 front destructuring', files: { 'web/src/components/zz-e.ts': 'const { VITE_X } = import.meta.env\nexport const x = VITE_X\n' } },
  { id: 'G5', name: 'g5 front colchete', files: { 'web/src/pages/zz-e.ts': "export const x = import.meta.env['VITE_X']\n" } },
  { id: 'G5', name: 'g5 front alias', files: { 'web/src/zz-m.ts': 'const meta = import.meta\nexport const x = meta.env\n' } },
  { id: 'G5', name: 'g5 test api', files: { 'api/src/services/zz-env.test.ts': "import { it } from 'vitest'\nit('x', () => { console.log(process.env.HOME) })\n" } },
  // G6
  { id: 'G6', name: 'g6 multer type', files: { 'api/src/services/zz-m.ts': "import type { File } from 'multer'\nexport type F = File\n" } },
  { id: 'G6', name: 'g6 response type', files: { 'api/src/services/zz-r.ts': "import type { Response } from 'express'\nexport type R = Response\n" } },
  { id: 'G6', name: 'g6 export type from', files: { 'api/src/services/zz-x.ts': "export type { Request } from 'express'\n" } },
  { id: 'G6', name: 'g6 http type', files: { 'api/src/services/zz-h.ts': "import type { HttpError } from '../http/errors'\nexport type H = HttpError\n" } },
  { id: 'G6', name: 'g6 require express', files: { 'api/src/services/zz-q.ts': "export const e = require('express')\n" } },
  { id: 'G6', name: 'g6 import dinamico', files: { 'api/src/services/zz-i.ts': "export const e = () => import('express')\n" } },
  { id: 'G6', name: 'g6 http middleware', files: { 'api/src/services/zz-mid.ts': "import { requireAuth } from '../http/middlewares/auth'\nexport const r = requireAuth\n" } },
  { id: 'G6', name: 'g6 test importa http', files: { 'api/src/services/zz-t.test.ts': "import { it } from 'vitest'\nimport { HttpError } from '../http/errors'\nit('x', () => { new HttpError(1, 'a', 'b') })\n" } },
  // G7
  { id: 'G7', name: 'g7 http openai', files: { 'api/src/http/zz-o.ts': "import OpenAI from 'openai'\nexport const o = OpenAI\n" } },
  { id: 'G7', name: 'g7 type openai domain', files: { 'api/src/domain/zz-o.ts': "import type OpenAI from 'openai'\nexport type O = OpenAI\n" } },
  { id: 'G7', name: 'g7 subpath', files: { 'api/src/jobs/zz-o.ts': "import { toFile } from 'openai/uploads'\nexport const t = toFile\n" } },
  { id: 'G7', name: 'g7 web openai', files: { 'web/src/zz-o.ts': "import OpenAI from 'openai'\nexport const o = OpenAI\n" } },
  { id: 'G7', name: 'g7 require', files: { 'api/src/repositories/zz-o.ts': "export const o = require('openai')\n" } },
  // G8
  { id: 'G8', name: 'g8 type api', files: { 'web/src/zz-t.ts': "import type { Ticket } from '../../api/src/domain/ticket'\nexport type T = Ticket\n" } },
  { id: 'G8', name: 'g8 dinamico', files: { 'web/src/pages/zz-d.ts': "export const l = () => import('../../../api/src/domain/ticket')\n" } },
  { id: 'G8', name: 'g8 export type from', files: { 'web/src/utils/zz-e.ts': "export type { Role } from '../../../api/src/domain/ticket'\n" } },
  { id: 'G8', name: 'g8 valor', files: { 'web/src/zz-v.ts': "import { TICKET_STATUSES } from '../../api/src/domain/ticket'\nexport const s = TICKET_STATUSES\n" } },
  // G9
  { id: 'G9', name: 'g9 ciclo de 3', files: { 'api/src/domain/zz-a.ts': "import { b } from './zz-b'\nexport const a = () => b\n", 'api/src/domain/zz-b.ts': "import { c } from './zz-c'\nexport const b = () => c\n", 'api/src/domain/zz-c.ts': "import { a } from './zz-a'\nexport const c = () => a\n" } },
  { id: 'G9', name: 'g9 ciclo so de tipo', files: { 'api/src/domain/zz-ta.ts': "import type { B } from './zz-tb'\nexport type A = { b: B }\n", 'api/src/domain/zz-tb.ts': "import type { A } from './zz-ta'\nexport type B = { a: A }\n" } },
  { id: 'G9', name: 'g9 auto import', files: { 'web/src/zz-self.ts': "import { x } from './zz-self'\nexport const y = x\nexport const z = 1\n" } },
  { id: 'G9', name: 'g9 ciclo web tsx', files: { 'web/src/components/zz-a.tsx': "import B from './zz-b'\nexport default function A() { return <B /> }\n", 'web/src/components/zz-b.tsx': "import A from './zz-a'\nexport default function B() { return <A /> }\n" } },
  // G10
  { id: 'G10', name: 'g10 arquivo web', files: { 'web/src/utils/zz-morto.ts': 'export const x = 1\n' } },
  { id: 'G10', name: 'g10 tipo sem uso', files: { 'api/src/domain/zz-tipo.ts': 'export type Orfao = { a: number }\n' } },
  { id: 'G10', name: 'g10 export de arquivo usado', files: { 'api/src/services/zz-usado.ts': 'export const usado = 1\nexport const sobra = 2\n', 'api/src/services/zz-usado.test.ts': "import { it } from 'vitest'\nimport { usado } from './zz-usado'\nit('x', () => { console.log(usado) })\n" } },
  { id: 'G10', name: 'g10 dep web', pkg: ['web', 'left-pad', '1.3.0'], files: {} },
  { id: 'G10', name: 'g10 devdep api', pkg: ['api', 'left-pad', '1.3.0', true], files: {} },
  { id: 'G10', name: 'g10 enum sem uso', files: { 'api/src/domain/zz-enum.ts': 'export enum Cor { Azul, Verde }\n' } },
  // G11 / G12
  { id: 'G11', name: 'g11 ts-ignore', files: { 'api/src/domain/zz-s.ts': '// @ts-ignore\nexport const a: number = 1\n' } },
  { id: 'G11', name: 'g11 eslint-disable', files: { 'web/src/zz-s.ts': '/* eslint-disable */\nexport const a = 1\n' } },
  { id: 'G12', name: 'g12 localhost', files: { 'web/src/zz-l.ts': "export const u = 'http://localhost:4000/api'\n" } },
  { id: 'G12', name: 'g12 tmp', files: { 'api/src/services/zz-t.ts': "export const d = '/tmp/uploads'\n" } },
]

const only = process.argv[2]
let falhas = 0
for (const c of cases) {
  if (only && !c.name.includes(only)) continue
  const created = []
  for (const [file, content] of Object.entries(c.files)) {
    const abs = path.join(ROOT, file)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content)
    created.push(abs)
  }
  let pkgFile
  if (c.pkg) {
    pkgFile = path.join(ROOT, c.pkg[0], 'package.json')
    execSync(`npm pkg set "${c.pkg[3] ? 'devDependencies' : 'dependencies'}.${c.pkg[1]}=${c.pkg[2]}"`, { cwd: path.join(ROOT, c.pkg[0]), stdio: 'ignore' })
  }
  const r = spawnSync('node', ['scripts/gates.mjs'], { cwd: ROOT, encoding: 'utf8' })
  const lines = r.stdout.split('\n')
  const terms = c.pkg ? [c.pkg[1]] : Object.keys(c.files).filter((f) => !f.endsWith('.test.ts') || Object.keys(c.files).length === 1).map((f) => path.basename(f))
  const ok = terms.some((t) => lines.some((l) => l.includes(t) && new RegExp(`(^|\\s)${c.id}(\\s|$)`).test(l)))
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${c.id.padEnd(4)} ${c.name} (exit ${r.status})`)
  if (!ok) {
    falhas++
    console.log(lines.filter((l) => /^G\d+ /.test(l)).slice(0, 8).map((l) => '        ' + l).join('\n'))
  }
  for (const f of created) fs.rmSync(f, { force: true })
  if (pkgFile) execSync(`git checkout -q -- ${path.relative(ROOT, pkgFile)}`, { cwd: ROOT })
}
execSync('find api/src web/src -type d -empty -delete', { cwd: ROOT })
console.log(falhas ? `\n${falhas} lacuna(s)` : '\ntodas barradas')
