export interface BaseErpConfig {
  readonly baseUrl: string
  readonly username: string
  readonly password: string
  readonly timeoutMs: number
  readonly dryRun: boolean
}

export function envBool(env: NodeJS.ProcessEnv, name: string, fallback: boolean): boolean {
  const raw = env[name]?.trim().toLowerCase()
  if (!raw) {
    return fallback
  }
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on'
}

export function envInt(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name]?.trim()
  if (!raw) {
    return fallback
  }
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function envFloat(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name]?.trim()
  if (!raw) {
    return fallback
  }
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function readBaseErpConfig(env: NodeJS.ProcessEnv = process.env): BaseErpConfig {
  const baseUrl = (env.ERP_BASE_URL?.trim() ?? 'http://172.16.1.2:800').replace(/\/+$/, '')
  const timeoutSec = envFloat(env, 'ERP_TIMEOUT_SECONDS', 30)
  return {
    baseUrl,
    username: env.ERP_USERNAME?.trim() ?? '',
    password: env.ERP_PASSWORD ?? '',
    timeoutMs: Math.max(1000, Math.round(timeoutSec * 1000)),
    dryRun: envBool(env, 'ERP_DRY_RUN', false)
  }
}
