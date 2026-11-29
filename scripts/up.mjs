// Sobe o Balcão inteiro desta cópia: dependências, hook do Git, Postgres, migrations, seed, API, worker e front.
// Pode rodar quantas vezes for preciso: o que já está no ar é mantido e a seed é idempotente.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {
  DEFAULT_PORTS,
  LOG_DIR,
  ROOT,
  SEED_ACCOUNTS,
  UPLOAD_DIR,
  compose,
  currentDockerContext,
  dockerAvailable,
  identity,
  isAlive,
  isOurProcess,
  loadState,
  pickPort,
  saveState,
  sleep,
  useDockerContext,
} from './lib/instance.mjs'

// Estas variáveis são da cópia: vêm do api/.env gerado ou são definidas aqui, nunca do shell de quem chamou
// (um DATABASE_URL esquecido no terminal já levou a API de uma cópia para o banco de outra).
for (const key of ['DATABASE_URL', 'DATABASE_URL_TEST', 'PORT', 'UPLOAD_DIR', 'WEB_ORIGIN', 'WEB_PORT', 'VITE_API_URL', 'DB_PORT', 'DB_NAME']) {
  delete process.env[key]
}

const { project, dbName } = identity()
const API_DIR = path.join(ROOT, 'api')
const WEB_DIR = path.join(ROOT, 'web')
const log = (message) => console.log(`[up] ${message}`)

function fail(message) {
  console.error(`\n[up] ERRO: ${message}`)
  process.exit(1)
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', ...options })
  if (result.status !== 0) fail(`falhou: ${command} ${args.join(' ')}`)
}

// ---------- 1. dependências ----------

function needsInstall(dir) {
  const modules = path.join(dir, 'node_modules')
  const marker = path.join(modules, '.package-lock.json')
  if (!fs.existsSync(marker)) return true
  return fs.statSync(path.join(dir, 'package-lock.json')).mtimeMs > fs.statSync(marker).mtimeMs
}

function ensureDependencies() {
  for (const dir of [ROOT, API_DIR, WEB_DIR]) {
    if (!needsInstall(dir)) continue
    log(`npm ci em ${path.relative(ROOT, dir) || '.'}`)
    run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir })
  }
}

// ---------- 2. hook do Git ----------

function installGitHook() {
  const inside = spawnSync('git', ['rev-parse', '--git-dir'], { cwd: ROOT, stdio: 'pipe' })
  if (inside.status !== 0) {
    log('fora de um repositório Git: hook de pre-commit não instalado')
    return
  }
  spawnSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: ROOT })
  fs.chmodSync(path.join(ROOT, '.githooks', 'pre-commit'), 0o755)
  log('hook de pre-commit ativo (core.hooksPath=.githooks)')
}

// ---------- 3. portas ----------

async function choosePorts(state) {
  const taken = new Set()
  const ports = {}

  // Postgres: se o container desta cópia já está no ar, mantém a porta dele.
  const published = compose(project, ['port', 'db', '5432'])
  const runningDbPort = published.status === 0 ? Number(published.stdout.trim().split(':').pop()) : 0
  ports.db = runningDbPort || (await pickPort(state.ports.db, DEFAULT_PORTS.db, taken))
  taken.add(ports.db)

  for (const name of ['api', 'web']) {
    const pid = state.pids[name]
    const alive = isOurProcess(pid) && state.ports[name]
    ports[name] = alive ? state.ports[name] : await pickPort(state.ports[name], DEFAULT_PORTS[name], taken)
    taken.add(ports[name])
  }
  return ports
}

// ---------- 4. .env da API ----------

function parseEnv(text) {
  const values = {}
  for (const line of text.split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (match) values[match[1]] = match[2]
  }
  return values
}

function writeApiEnv(ports) {
  const example = parseEnv(fs.readFileSync(path.join(API_DIR, '.env.example'), 'utf8'))
  const envPath = path.join(API_DIR, '.env')
  const existing = fs.existsSync(envPath) ? parseEnv(fs.readFileSync(envPath, 'utf8')) : {}
  // Estas chaves o dev pode ajustar no api/.env (ex.: AI_MODE=openai); as demais são da cópia.
  const keep = ['JWT_SECRET', 'AI_MODE', 'OPENAI_API_KEY', 'TRIAGE_INTERVAL_MS']
  const values = { ...example }
  for (const key of keep) if (key in existing) values[key] = existing[key]

  const databaseUrl = `postgresql://balcao:balcao@localhost:${ports.db}/${dbName}`
  Object.assign(values, {
    DATABASE_URL: databaseUrl,
    DATABASE_URL_TEST: `postgresql://balcao:balcao@localhost:${ports.db}/${dbName}_test`,
    UPLOAD_DIR,
    PORT: String(ports.api),
    WEB_ORIGIN: `http://localhost:${ports.web}`,
  })
  fs.writeFileSync(envPath, Object.entries(values).map(([k, v]) => `${k}=${v}`).join('\n') + '\n')
  return values
}

// ---------- 5. banco ----------

function startDatabase(ports) {
  const env = { DB_PORT: String(ports.db), DB_NAME: dbName }
  log(`Postgres (projeto ${project}) na porta ${ports.db}`)
  const result = compose(project, ['up', '-d', '--wait'], env, { inherit: true })
  if (result.status !== 0) fail('não consegui subir o Postgres (docker compose up falhou)')
}

function ensureTestDatabase(env) {
  const testDb = `${dbName}_test`
  const exists = compose(project, ['exec', '-T', 'db', 'psql', '-U', 'balcao', '-d', dbName, '-tAc', `SELECT 1 FROM pg_database WHERE datname='${testDb}'`])
  if (exists.stdout.trim() !== '1') {
    compose(project, ['exec', '-T', 'db', 'psql', '-U', 'balcao', '-d', dbName, '-c', `CREATE DATABASE ${testDb}`])
  }
  run('npm', ['run', 'migrate', '--silent'], { cwd: API_DIR, env: { ...process.env, DATABASE_URL: env.DATABASE_URL_TEST } })
}

function prepareDatabase(env) {
  const apiEnv = { ...process.env, DATABASE_URL: env.DATABASE_URL }
  log('prisma generate')
  run('npm', ['run', 'generate', '--silent'], { cwd: API_DIR, env: apiEnv })
  log('migrations')
  run('npm', ['run', 'migrate', '--silent'], { cwd: API_DIR, env: apiEnv })
  log('seed (idempotente)')
  run('npm', ['run', 'seed', '--silent'], { cwd: API_DIR, env: apiEnv })
  ensureTestDatabase(env)
}

// ---------- 6. processos ----------

function start(name, dir, bin, args, env) {
  fs.mkdirSync(LOG_DIR, { recursive: true })
  const out = fs.openSync(path.join(LOG_DIR, `${name}.log`), 'a')
  const child = spawn(path.join(dir, 'node_modules', '.bin', bin), args, {
    cwd: dir,
    env: { ...process.env, ...env },
    detached: true,
    stdio: ['ignore', out, out],
  })
  child.unref()
  return child.pid
}

function logTail(name) {
  try {
    return fs.readFileSync(path.join(LOG_DIR, `${name}.log`), 'utf8').split('\n').slice(-15).join('\n')
  } catch {
    return '(sem log)'
  }
}

async function waitFor(name, pid, url, timeoutMs = 90000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (!isAlive(pid)) fail(`${name} encerrou ao subir. Últimas linhas de .balcao/logs/${name}.log:\n${logTail(name)}`)
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      /* ainda subindo */
    }
    await sleep(500)
  }
  fail(`${name} não respondeu em ${url}. Últimas linhas de .balcao/logs/${name}.log:\n${logTail(name)}`)
}

async function startServices(state, ports, apiEnv) {
  const pids = { ...state.pids }
  const apiUrl = `http://localhost:${ports.api}`
  const tsxArgs = (entry) => ['--env-file=.env', entry]

  if (!isOurProcess(pids.api)) {
    log(`API na porta ${ports.api}`)
    pids.api = start('api', API_DIR, 'tsx', tsxArgs('src/main.ts'), apiEnv)
  } else log('API já está no ar')

  if (!isOurProcess(pids.worker)) {
    log('worker de triagem')
    pids.worker = start('worker', API_DIR, 'tsx', tsxArgs('src/jobs/triage-worker.ts'), apiEnv)
  } else log('worker já está no ar')

  if (!isOurProcess(pids.web)) {
    log(`front na porta ${ports.web}`)
    pids.web = start('web', WEB_DIR, 'vite', [], { WEB_PORT: String(ports.web), VITE_API_URL: apiUrl })
  } else log('front já está no ar')

  saveState({ ...state, ports, pids, project, dbName, uploadDir: UPLOAD_DIR })
  await waitFor('api', pids.api, `http://127.0.0.1:${ports.api}/api/health`)
  await waitFor('web', pids.web, `http://localhost:${ports.web}/`)
  await sleep(500)
  if (!isAlive(pids.worker)) fail(`worker encerrou ao subir. Últimas linhas de .balcao/logs/worker.log:\n${logTail('worker')}`)
  return pids
}

// ---------- main ----------

async function main() {
  if (Number(process.versions.node.split('.')[0]) < 22) fail('precisa de Node.js 22 ou superior')
  const state = loadState()
  state.ports ??= {}
  state.pids ??= {}

  // Prefere o daemon da subida anterior (o Postgres da cópia pode estar nele); senão, o contexto atual.
  const context = state.dockerContext && dockerAvailable(state.dockerContext) ? state.dockerContext : currentDockerContext()
  useDockerContext(context)
  if (!dockerAvailable()) {
    fail('o Docker não está respondendo. Abra o Docker Desktop (macOS) ou inicie o serviço do Docker (Linux) e rode de novo.')
  }
  state.dockerContext = context
  log(`Docker: contexto ${context || 'padrão'}`)

  ensureDependencies()
  installGitHook()
  const ports = await choosePorts(state)
  const env = writeApiEnv(ports)
  fs.mkdirSync(UPLOAD_DIR, { recursive: true })

  startDatabase(ports)
  prepareDatabase(env)
  await startServices(state, ports, env)

  console.log(`
Balcão no ar (cópia: ${ROOT})

  API     http://localhost:${ports.api}   (saúde: /api/health)
  Front   http://localhost:${ports.web}
  Banco   ${env.DATABASE_URL}
          container do projeto ${project}
  Anexos  ${UPLOAD_DIR}
  IA      modo ${env.AI_MODE}
  Logs    ${path.join(LOG_DIR)}/{api,worker,web}.log

Contas da seed:
${SEED_ACCOUNTS.map(([papel, email, senha]) => `  ${papel.padEnd(10)} ${email}  ${senha}`).join('\n')}

Para derrubar esta cópia: npm run down`)
}

main().catch((err) => fail(err.stack || String(err)))
