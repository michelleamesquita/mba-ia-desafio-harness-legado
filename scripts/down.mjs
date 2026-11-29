// Derruba tudo que o `npm run up` desta cópia iniciou. Não mexe em outras cópias.
// Por padrão preserva o banco e os anexos; `npm run down -- --purge` apaga também os dados.
import fs from 'node:fs'
import { STATE_DIR, compose, dockerAvailable, identity, killGroup, loadState, saveState } from './lib/instance.mjs'

const purge = process.argv.includes('--purge')
const { project, dbName } = identity()
const state = loadState()
const log = (message) => console.log(`[down] ${message}`)

for (const name of ['web', 'worker', 'api']) {
  const stopped = await killGroup(state.pids?.[name])
  log(stopped ? `${name} encerrado` : `${name} não estava no ar`)
}

if (dockerAvailable()) {
  const result = compose(project, ['down', ...(purge ? ['--volumes'] : [])], { DB_NAME: dbName }, { inherit: true })
  log(result.status === 0 ? `Postgres do projeto ${project} derrubado` : 'não consegui derrubar o Postgres')
} else {
  log('Docker não está respondendo: nada a derrubar no Postgres')
}

if (purge) {
  fs.rmSync(STATE_DIR, { recursive: true, force: true })
  log('dados da cópia apagados (.balcao/)')
} else {
  saveState({ ...state, pids: {} })
}
