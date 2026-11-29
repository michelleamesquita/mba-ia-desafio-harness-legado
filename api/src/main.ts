import { buildServices } from './composition'
import { config } from './config/env'
import { createApp } from './http/app'

const app = createApp(buildServices())

app.listen(config.port, () => {
  console.log(`API rodando em http://localhost:${config.port}`)
})
