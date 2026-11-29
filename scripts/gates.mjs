// Gates do Balcão: roda TODAS as verificações (sem parar na primeira falha) e termina com uma linha
// por violação no formato `<ID> <arquivo> <detalhe>`. Sai com código 1 se qualquer regra falhar.
//
//   npm run gates                       todas as regras
//   npm run gates -- --only G1,G2       só essas (o hook de pre-commit usa isto)
//
// Regras: G1 tipos | G2 lint | G3 testes | G4 http sem repositório/Prisma | G5 ambiente só em config/
//         G6 serviço sem Express/http | G7 openai só em integrations/ | G8 web sem api/ | G9 sem ciclos
//         G10 código morto | G11 sem supressão de erro | G12 sem endereço fixo | G13 AGENTS.md não mente
//         (G11, G12 e G13 são regras próprias; motivação e exemplos em docs/gates.md)
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const BIN = (dir, name) => path.join(ROOT, dir, 'node_modules', '.bin', name)

const NAMES = {
  G1: 'tipos (tsc em api/ e web/)',
  G2: 'lint (eslint: variável/import sem uso, any explícito)',
  G3: 'testes unitários da API (vitest)',
  G4: 'http sem @prisma/client nem repositories (dependency-cruiser)',
  G5: 'process.env só em api/src/config, import.meta.env só em web/src/config (eslint)',
  G6: 'services sem express, multer nem http (dependency-cruiser)',
  G7: 'openai só em api/src/integrations (dependency-cruiser)',
  G8: 'web sem importar api (dependency-cruiser)',
  G9: 'sem import circular (dependency-cruiser)',
  G10: 'código morto: arquivo, export e dependência sem uso (knip)',
  G11: 'sem comentário de supressão de erro (varredura)',
  G12: 'sem endereço fixo fora de config/ (varredura)',
  G13: 'AGENTS.md: até 60 linhas, comandos e caminhos citados existem (varredura)',
}

function parseArgs() {
  const only = process.argv.find((arg, i) => process.argv[i - 1] === '--only')
  return only ? new Set(only.split(',').map((id) => id.trim().toUpperCase())) : null
}

function rel(file) {
  const abs = path.isAbsolute(file) ? file : path.join(ROOT, file)
  return path.relative(ROOT, abs).split(path.sep).join('/')
}

function exec(command, args, cwd = ROOT) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr += chunk))
    child.on('error', (err) => resolve({ status: 127, stdout, stderr: String(err) }))
    child.on('close', (status) => resolve({ status, stdout, stderr }))
  })
}

const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim().slice(0, 160)

// Se a ferramenta quebrar (não conseguir rodar), isso é uma violação: gate que não roda não passa.
function toolFailure(id, where, result) {
  return [{ id, file: where, detail: `a ferramenta não rodou: ${oneLine(result.stderr || result.stdout) || `código ${result.status}`}` }]
}

// ---------- G1: tipos ----------

async function runTypes() {
  const violations = []
  for (const dir of ['api', 'web']) {
    const result = await exec(BIN(dir, 'tsc'), ['--noEmit', '--pretty', 'false', '-p', dir])
    const lines = result.stdout.split('\n').filter((line) => /error TS\d+/.test(line))
    for (const line of lines) {
      const match = line.match(/^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/)
      if (match) violations.push({ id: 'G1', file: rel(match[1]), detail: `linha ${match[2]} ${match[3]}: ${oneLine(match[4])}` })
      else violations.push({ id: 'G1', file: `${dir}/tsconfig.json`, detail: oneLine(line) })
    }
    if (result.status !== 0 && lines.length === 0) violations.push(...toolFailure('G1', dir, result))
  }
  return violations
}

// ---------- G2 e G5: eslint ----------

async function runLint() {
  const result = await exec(path.join(ROOT, 'node_modules', '.bin', 'eslint'), ['-f', 'json', 'api', 'web'])
  let report
  try {
    report = JSON.parse(result.stdout)
  } catch {
    return toolFailure('G2', 'eslint.config.mjs', result)
  }
  const violations = []
  for (const file of report) {
    for (const m of file.messages) {
      const isG5 = m.ruleId === 'no-restricted-syntax' && m.message.startsWith('G5:')
      violations.push({
        id: isG5 ? 'G5' : 'G2',
        file: rel(file.filePath),
        detail: `linha ${m.line} ${m.ruleId ?? 'erro'}: ${oneLine(isG5 ? m.message.slice(3) : m.message)}`,
      })
    }
  }
  return violations
}

// ---------- G3: testes ----------

async function runTests() {
  const output = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-vitest-')), 'resultado.json')
  const result = await exec(BIN('api', 'vitest'), ['run', '--reporter=json', `--outputFile=${output}`], path.join(ROOT, 'api'))
  let report
  try {
    report = JSON.parse(fs.readFileSync(output, 'utf8'))
  } catch {
    return result.status === 0 ? [] : toolFailure('G3', 'api/src', result)
  }
  const violations = []
  for (const file of report.testResults) {
    if (file.status === 'passed') continue
    const failed = (file.assertionResults || []).filter((t) => t.status === 'failed').map((t) => t.title)
    const detail = failed.length ? `teste falhou: ${failed.join('; ')}` : oneLine(file.message || 'o arquivo de teste não carregou')
    violations.push({ id: 'G3', file: rel(file.name), detail })
  }
  if (result.status !== 0 && violations.length === 0) return toolFailure('G3', 'api/src', result)
  return violations
}

// ---------- G4, G6, G7, G8, G9: dependency-cruiser ----------

async function runArchitecture() {
  const result = await exec(path.join(ROOT, 'node_modules', '.bin', 'depcruise'), [
    'api/src',
    'web/src',
    '--config',
    '.dependency-cruiser.cjs',
    '--output-type',
    'json',
  ])
  let report
  try {
    report = JSON.parse(result.stdout)
  } catch {
    return toolFailure('G4', '.dependency-cruiser.cjs', result)
  }
  return report.summary.violations.map((v) => {
    const id = v.rule.name.split('-')[0]
    if (v.type === 'cycle' || v.cycle) {
      const path = [v.from, ...v.cycle.map((step) => step.name)].join(' -> ')
      return { id, file: v.from, detail: `ciclo: ${path}` }
    }
    return { id, file: v.from, detail: `importa ${v.to}` }
  })
}

// ---------- G10: knip ----------

async function runDeadCode() {
  const violations = []
  for (const dir of ['api', 'web']) {
    const result = await exec(path.join(ROOT, 'node_modules', '.bin', 'knip'), ['--reporter', 'json'], path.join(ROOT, dir))
    let report
    try {
      report = JSON.parse(result.stdout)
    } catch {
      violations.push(...toolFailure('G10', `${dir}/knip.json`, result))
      continue
    }
    for (const issue of report.issues) {
      const file = `${dir}/${issue.file}`
      for (const f of issue.files || []) violations.push({ id: 'G10', file: `${dir}/${f.name || issue.file}`, detail: 'arquivo sem uso' })
      for (const dep of [...(issue.dependencies || []), ...(issue.devDependencies || [])]) {
        violations.push({ id: 'G10', file: `${dir}/package.json`, detail: `dependência sem uso: ${dep.name}` })
      }
      for (const kind of ['exports', 'types', 'enumMembers', 'namespaceMembers', 'duplicates']) {
        for (const item of issue[kind] || []) {
          violations.push({ id: 'G10', file, detail: `export sem uso (${kind}): ${item.name}` })
        }
      }
    }
  }
  return violations
}

// ---------- G11 e G12: varreduras de texto ----------

function sourceFiles() {
  const found = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (/\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(entry.name)) found.push(full)
    }
  }
  for (const dir of ['api/src', 'web/src']) if (fs.existsSync(path.join(ROOT, dir))) walk(path.join(ROOT, dir))
  return found
}

const SUPPRESSION = /(eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck)/
const FIXED_ADDRESS = [
  /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?!:\$\{)/,
  /(?:localhost|127\.0\.0\.1|0\.0\.0\.0):\d{2,5}/,
  /['"`]\/tmp\//,
  /\.listen\(\s*\d+/,
  /postgres(?:ql)?:\/\//,
]

async function runScans() {
  const violations = []
  for (const file of sourceFiles()) {
    const name = rel(file)
    const inConfig = /^(api|web)\/src\/config\//.test(name)
    fs.readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, index) => {
        const suppression = line.match(SUPPRESSION)
        if (suppression) violations.push({ id: 'G11', file: name, detail: `linha ${index + 1}: ${suppression[1]}` })
        if (!inConfig && FIXED_ADDRESS.some((pattern) => pattern.test(line))) {
          violations.push({ id: 'G12', file: name, detail: `linha ${index + 1}: endereço fixo, leia de config/` })
        }
      })
  }
  return violations
}

// ---------- G13: a documentação para agentes não mente ----------

const AGENTS_MAX_LINES = 60

function findFiles(name) {
  const found = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', '.balcao', 'dist'].includes(entry.name)) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name === name) found.push(full)
    }
  }
  walk(ROOT)
  return found
}

function npmScripts() {
  const names = new Set()
  for (const dir of ['.', 'api', 'web']) {
    const file = path.join(ROOT, dir, 'package.json')
    if (fs.existsSync(file)) Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).scripts || {}).forEach((n) => names.add(n))
  }
  return names
}

async function runDocs() {
  const violations = []
  const scripts = npmScripts()
  const agentsFiles = findFiles('AGENTS.md')
  const rootAgents = path.join(ROOT, 'AGENTS.md')

  if (!fs.existsSync(rootAgents)) violations.push({ id: 'G13', file: 'AGENTS.md', detail: 'não existe na raiz' })
  const claude = path.join(ROOT, 'CLAUDE.md')
  if (fs.existsSync(claude) && !/AGENTS\.md/.test(fs.readFileSync(claude, 'utf8'))) {
    violations.push({ id: 'G13', file: 'CLAUDE.md', detail: 'precisa apontar para o AGENTS.md' })
  }

  for (const file of agentsFiles) {
    const name = rel(file)
    const text = fs.readFileSync(file, 'utf8')
    const lines = text.split('\n')
    const total = lines.length - (text.endsWith('\n') ? 1 : 0)
    if (file === rootAgents && total > AGENTS_MAX_LINES) {
      violations.push({ id: 'G13', file: name, detail: `tem ${total} linhas (máximo ${AGENTS_MAX_LINES}): mova o detalhe para docs/` })
    }
    lines.forEach((line, index) => {
      for (const [, span] of line.matchAll(/`([^`]+)`/g)) {
        const cited = [...span.matchAll(/\bnpm run ([a-z][\w:-]*)/g), ...span.matchAll(/\bnpm (test|start)\b/g)]
        for (const match of cited) {
          if (!scripts.has(match[1])) {
            violations.push({ id: 'G13', file: name, detail: `linha ${index + 1}: script npm inexistente: ${match[1]}` })
          }
        }
        for (const word of span.split(/\s+/)) {
          const candidate = word.replace(/[,;.]+$/, '').replace(/:\d+$/, '')
          if (!/^[\w.@-]+(\/[\w.@-]+)+\/?$/.test(candidate) || candidate.startsWith('@')) continue
          if (!fs.existsSync(path.join(ROOT, candidate))) {
            violations.push({ id: 'G13', file: name, detail: `linha ${index + 1}: caminho inexistente: ${candidate}` })
          }
        }
      }
    })
  }
  return violations
}

// ---------- orquestração ----------

const TOOLS = [
  { ids: ['G1'], run: runTypes },
  { ids: ['G2', 'G5'], run: runLint },
  { ids: ['G3'], run: runTests },
  { ids: ['G4', 'G6', 'G7', 'G8', 'G9'], run: runArchitecture },
  { ids: ['G10'], run: runDeadCode },
  { ids: ['G11', 'G12'], run: runScans },
  { ids: ['G13'], run: runDocs },
]

const only = parseArgs()
const selected = TOOLS.filter((tool) => !only || tool.ids.some((id) => only.has(id)))
const started = Date.now()

const results = await Promise.all(
  selected.map(async (tool) => {
    const t0 = Date.now()
    try {
      return { tool, violations: await tool.run(), seconds: (Date.now() - t0) / 1000 }
    } catch (err) {
      return {
        tool,
        violations: [{ id: tool.ids[0], file: 'scripts/gates.mjs', detail: `erro no gate: ${oneLine(err.stack || err)}` }],
        seconds: (Date.now() - t0) / 1000,
      }
    }
  }),
)

const all = results.flatMap((r) => r.violations).filter((v) => !only || only.has(v.id))
const order = (id) => Number(id.slice(1))
all.sort((a, b) => order(a.id) - order(b.id) || a.file.localeCompare(b.file))

console.log('Gates do Balcão')
for (const id of Object.keys(NAMES)) {
  if (only && !only.has(id)) continue
  if (!selected.some((tool) => tool.ids.includes(id))) continue
  const count = all.filter((v) => v.id === id).length
  console.log(`  ${id.padEnd(4)} ${count === 0 ? 'ok   ' : 'FALHA'}  ${NAMES[id]}${count ? ` (${count})` : ''}`)
}

if (all.length === 0) {
  console.log(`\nTodos os gates passaram (${((Date.now() - started) / 1000).toFixed(1)}s).`)
} else {
  console.log(`\nViolações (${all.length}):`)
  for (const v of all) console.log(`${v.id} ${v.file} ${v.detail}`)
  console.log(`\n${all.length} violação(ões). Corrija pela lista acima; regras e motivação em docs/gates.md.`)
  process.exitCode = 1
}
