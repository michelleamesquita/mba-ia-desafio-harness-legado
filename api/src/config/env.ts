import { z } from 'zod'

// Único lugar da API que lê process.env (gate G5). O resto do código recebe a configuração daqui.

function numberWithDefault(fallback: number) {
  return z
    .string()
    .optional()
    .transform((value) => Number(value || fallback))
}

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: numberWithDefault(4000),
  JWT_SECRET: z
    .string()
    .optional()
    .transform((value) => value || 'dev-secret'),
  AI_MODE: z
    .string()
    .optional()
    .transform((value) => (value === 'openai' ? ('openai' as const) : ('fake' as const))),
  OPENAI_API_KEY: z.string().optional(),
  UPLOAD_DIR: z.string().min(1),
  TRIAGE_INTERVAL_MS: numberWithDefault(2000),
  WEB_ORIGIN: z
    .string()
    .optional()
    .transform((value) => value || 'http://localhost:5173'),
})

const env = schema.parse(process.env)

export const config = {
  nodeEnv: env.NODE_ENV,
  databaseUrl: env.DATABASE_URL,
  port: env.PORT,
  jwtSecret: env.JWT_SECRET,
  aiMode: env.AI_MODE,
  openaiApiKey: env.OPENAI_API_KEY,
  uploadDir: env.UPLOAD_DIR,
  triageIntervalMs: env.TRIAGE_INTERVAL_MS,
  webOrigin: env.WEB_ORIGIN,
}
