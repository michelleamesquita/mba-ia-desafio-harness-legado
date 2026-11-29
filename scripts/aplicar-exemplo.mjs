// Planta o exemplo de violação de uma regra própria (gates/exemplos/<ID>-*), roda os gates,
// mostra a lista e desfaz tudo. Sai com 0 se os gates falharam citando a regra (o esperado).
//
//   npm run gates:exemplo -- G11      (também G12 e G13)
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const id = (process.argv[2] || '').toUpperCase()
const examples = path.join(ROOT, 'gates', 'exemplos')
const folder = fs.existsSync(examples) ? fs.readdirSync(examples).find((name) => name.startsWith(`${id}-`)) : undefined

if (!folder) {
  console.error('Uso: npm run gates:exemplo -- <G11|G12|G13>')
  process.exit(2)
}

const base = path.join(examples, folder, 'arquivos')
const planted = []
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (entry.name.endsWith('.modelo')) planted.push(path.join(ROOT, path.relative(base, full).replace(/\.modelo$/, '')))
  }
}
walk(base)

const sources = planted.map((target) => path.join(base, path.relative(ROOT, target) + '.modelo'))
let status = 1
try {
  planted.forEach((target, i) => {
    if (fs.existsSync(target)) throw new Error(`${path.relative(ROOT, target)} já existe: remova antes de aplicar o exemplo`)
    fs.writeFileSync(target, fs.readFileSync(sources[i]))
  })
  console.log(`Exemplo ${folder} aplicado em: ${planted.map((f) => path.relative(ROOT, f)).join(', ')}\n`)
  const result = spawnSync('node', ['scripts/gates.mjs'], { cwd: ROOT, encoding: 'utf8' })
  console.log(result.stdout)
  const cited = result.stdout.split('\n').some((line) => new RegExp(`^${id} `).test(line))
  status = result.status !== 0 && cited ? 0 : 1
  console.log(status === 0 ? `OK: os gates falharam citando ${id}.` : `ERRO: os gates não barraram o exemplo de ${id}.`)
} finally {
  for (const target of planted) fs.rmSync(target, { force: true })
  console.log('Exemplo desfeito.')
}
process.exit(status)
