// Identidade e estado de UMA cópia do Balcão (um clone ou uma worktree).
// Tudo que é próprio da cópia (portas, banco, anexos, pids, logs) é derivado daqui,
// para que duas cópias nunca dividam nada.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'))
export const STATE_DIR = path.join(ROOT, '.balcao')
export const LOG_DIR = path.join(STATE_DIR, 'logs')
export const UPLOAD_DIR = path.join(STATE_DIR, 'uploads')
const STATE_FILE = path.join(STATE_DIR, 'state.json')

export const DEFAULT_PORTS = { api: 4000, web: 5173, db: 5432 }
const FORBIDDEN_PORTS = new Set([3000]) // 3000 é de outro sistema da empresa

export const SEED_ACCOUNTS = [
  ['admin', 'admin@balcao.dev', 'Admin@123'],
  ['atendente', 'agente@balcao.dev', 'Agente@123'],
  ['cliente', 'cliente@balcao.dev', 'Cliente@123'],
]

export function identity() {
  const hash = createHash('sha1').update(ROOT).digest('hex').slice(0, 6)
  const base =
    path
      .basename(ROOT)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'copia'
  return { hash, project: `balcao-${base}-${hash}`, dbName: `balcao_${hash}` }
}

export function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
  } catch {
    return { ports: {}, pids: {} }
  }
}

export function saveState(state) {
  fs.mkdirSync(STATE_DIR, { recursive: true })
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n')
}

// ---------- processos ----------

export function isAlive(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err.code === 'EPERM'
  }
}

// Só mexe no pid se ele ainda for um processo desta cópia (evita matar um pid reaproveitado).
export function isOurProcess(pid) {
  if (!isAlive(pid)) return false
  try {
    const command = execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' })
    return command.includes(ROOT)
  } catch {
    return false
  }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function killGroup(pid) {
  if (!isOurProcess(pid)) return false
  const signal = (name) => {
    try {
      process.kill(-pid, name)
    } catch {
      /* o grupo já terminou */
    }
  }
  signal('SIGTERM')
  for (let i = 0; i < 50 && isAlive(pid); i++) await sleep(100)
  if (isAlive(pid)) signal('SIGKILL')
  return true
}

// ---------- portas ----------

function canListen(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => server.close(() => resolve(true)))
    server.listen(port)
  })
}

function canConnect(port, host) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host })
    socket.setTimeout(500)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
  })
}

export async function isPortFree(port) {
  if (FORBIDDEN_PORTS.has(port)) return false
  if (!(await canListen(port))) return false
  return !(await canConnect(port, '127.0.0.1')) && !(await canConnect(port, '::1'))
}

// Prefere a porta já usada por esta cópia, depois o padrão histórico e, se estiver ocupada, a próxima livre.
export async function pickPort(preferred, fallbackStart, taken) {
  const candidates = [preferred, fallbackStart].filter(Boolean)
  for (const port of candidates) {
    if (!taken.has(port) && (await isPortFree(port))) return port
  }
  for (let port = fallbackStart + 1; port < 65000; port++) {
    if (!taken.has(port) && (await isPortFree(port))) return port
  }
  throw new Error(`nenhuma porta livre a partir de ${fallbackStart}`)
}

// ---------- docker ----------

// O Docker pode ter mais de um daemon (Docker Desktop, Colima...) e o contexto padrão muda sozinho.
// A subida grava o contexto que usou e a descida volta a ele, senão derrubaria o daemon errado.
let dockerContext = ''

export function useDockerContext(context) {
  dockerContext = context || ''
}

export function currentDockerContext() {
  const result = spawnSync('docker', ['context', 'show'], { encoding: 'utf8', stdio: 'pipe' })
  return result.status === 0 ? result.stdout.trim() : ''
}

function dockerEnv() {
  return dockerContext ? { DOCKER_CONTEXT: dockerContext } : {}
}

export function compose(project, args, env = {}, options = {}) {
  return spawnSync('docker', ['compose', '-p', project, '-f', path.join(ROOT, 'docker-compose.yml'), ...args], {
    cwd: ROOT,
    // DB_PORT/DB_NAME de fora nunca valem: só os que o chamador passa.
    env: { ...process.env, DB_PORT: undefined, DB_NAME: undefined, ...dockerEnv(), ...env },
    encoding: 'utf8',
    stdio: options.inherit ? 'inherit' : 'pipe',
  })
}

export function dockerAvailable(context = dockerContext) {
  const env = context ? { ...process.env, DOCKER_CONTEXT: context } : process.env
  return spawnSync('docker', ['info'], { encoding: 'utf8', stdio: 'pipe', env }).status === 0
}

export function containerIds(project) {
  const result = compose(project, ['ps', '-a', '-q'])
  return result.status === 0 ? result.stdout.split('\n').filter(Boolean) : []
}
