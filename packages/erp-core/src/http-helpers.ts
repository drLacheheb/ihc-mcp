import { McpDomainError } from './errors'

export function buildQueryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      search.set(key, String(value))
    }
  }
  const encoded = search.toString()
  return encoded.length > 0 ? `?${encoded}` : ''
}

export function storeResponseCookies(jar: Map<string, string>, response: Response): void {
  const setCookies =
    typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : []
  const fallback = response.headers.get('set-cookie')
  let rawList: string[] = setCookies
  if (rawList.length === 0 && fallback) {
    rawList = [fallback]
  }
  for (const header of rawList) {
    const firstPart = header.split(';')[0]?.trim() ?? ''
    const eqIndex = firstPart.indexOf('=')
    if (eqIndex > 0) {
      jar.set(firstPart.slice(0, eqIndex).trim(), firstPart.slice(eqIndex + 1).trim())
    }
  }
}

export function formatCookieHeader(jar: Map<string, string>): string {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
}

export function isLoginRedirect(response: Response): boolean {
  if (response.status < 300 || response.status >= 400) {
    return false
  }
  const location = (response.headers.get('location') ?? '').toLowerCase()
  return location.includes('account/logon') || location.includes('login')
}

export async function parseErpJson(response: Response, context: string): Promise<unknown> {
  const text = (await response.text()).trim()
  if (text.length === 0) {
    return null
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    const lower = text.toLowerCase()
    if (lower.includes('divlogin') || lower.includes('account/logon')) {
      throw new McpDomainError(
        'AUTHENTICATION',
        `ERP server returned the login page instead of JSON during ${context}.`,
        'Check ERP_USERNAME and ERP_PASSWORD in your MCP config.'
      )
    }
    throw new McpDomainError(
      'PROTOCOL',
      `ERP server returned non-JSON for ${context} (HTTP ${String(response.status)}): ${text.slice(0, 220)}`,
      'Verify ERP_BASE_URL points to the ERP server root URL (e.g. http://172.16.1.2:800).'
    )
  }
}

export function asObjectOrNull(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function extractMessage(obj: Record<string, unknown>, fallback: string): string {
  const msg = obj.message
  return typeof msg === 'string' && msg.trim().length > 0 ? msg : fallback
}

export function asStr(value: unknown): string {
  if (typeof value === 'string') {
    return value
  }
  return typeof value === 'number' ? String(value) : ''
}

export function asNum(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function assertRedirectLoginOutcome(resp: Response): void {
  const loc = (resp.headers.get('location') ?? '').toLowerCase()
  if (loc.includes('scheduledpasswordchange')) {
    throw new McpDomainError(
      'AUTHENTICATION',
      'ERP server requires a scheduled password change for this account.',
      'Sign into the ERP web interface once to update your password, then update ERP_PASSWORD.'
    )
  }
  if (loc.includes('account/logon')) {
    throw new McpDomainError('AUTHENTICATION', 'ERP server rejected login credentials.')
  }
}

export async function verifyLoginResponse(resp: Response): Promise<void> {
  if (resp.status >= 300 && resp.status < 400) {
    assertRedirectLoginOutcome(resp)
    return
  }
  if (resp.status !== 200) {
    throw new McpDomainError(
      'AUTHENTICATION',
      `Unexpected HTTP ${String(resp.status)} from ERP /Account/LogOn.`
    )
  }
  const text = await resp.text()
  if (text.trimStart().startsWith('{')) {
    const parsed = JSON.parse(text) as Record<string, unknown>
    if (parsed.status === true) {
      return
    }
    throw new McpDomainError(
      'AUTHENTICATION',
      `ERP login failed: ${extractMessage(parsed, 'Invalid username or password.')}`,
      'Verify ERP_USERNAME and ERP_PASSWORD in your MCP config.'
    )
  }
  const lower = text.toLowerCase()
  if (lower.includes('license error') || lower.includes('divlogin')) {
    throw new McpDomainError(
      'AUTHENTICATION',
      'ERP login failed (returned login or license error page).'
    )
  }
}
