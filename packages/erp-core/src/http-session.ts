import { McpDomainError } from './errors'
import {
  buildQueryString,
  formatCookieHeader,
  isLoginRedirect,
  parseErpJson,
  storeResponseCookies,
  verifyLoginResponse
} from './http-helpers'

export interface HttpSessionConfig {
  readonly baseUrl: string
  readonly username: string
  readonly password: string
  readonly timeoutMs?: number | undefined
  readonly userAgent?: string | undefined
  readonly fetchImpl?: typeof fetch | undefined
}

export interface RawRequestOptions {
  readonly method: 'GET' | 'POST'
  readonly path: string
  readonly params?: Record<string, string | number | undefined> | undefined
  readonly formBody?: string | undefined
  readonly accept?: string | undefined
  readonly followRedirects?: boolean | undefined
  readonly context: string
}

export interface RawHttpResult {
  readonly status: number
  readonly contentType: string
  readonly location: string | null
  readonly bytes: Uint8Array
}

export class ErpHttpSession {
  readonly baseUrl: string
  readonly username: string
  private readonly password: string
  private readonly timeoutMs: number
  private readonly userAgent: string
  private readonly fetchImpl: typeof fetch
  private readonly cookies = new Map<string, string>()
  private authenticated = false

  constructor(config: HttpSessionConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '')
    this.username = config.username.trim()
    this.password = config.password
    this.timeoutMs = config.timeoutMs ?? 30_000
    this.userAgent = config.userAgent ?? 'ihc-toy/0.1.0'
    this.fetchImpl = config.fetchImpl ?? fetch
  }

  get isConfigured(): boolean {
    return this.username.length > 0 && this.password.length > 0
  }

  async rawFetch(url: string, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers)
    headers.set('User-Agent', this.userAgent)
    const cookieHeader = formatCookieHeader(this.cookies)
    if (cookieHeader.length > 0) {
      headers.set('Cookie', cookieHeader)
    }
    try {
      const response = await this.fetchImpl(url, {
        ...init,
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(this.timeoutMs)
      })
      storeResponseCookies(this.cookies, response)
      return response
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      throw new McpDomainError(
        'NETWORK',
        `Unable to reach ERP server at ${this.baseUrl}: ${msg}`,
        'Verify the workstation is on the clinic LAN and ERP_BASE_URL is reachable.'
      )
    }
  }

  async ensureAuthenticated(force = false): Promise<void> {
    if (this.authenticated && !force) {
      return
    }
    if (!this.isConfigured) {
      throw new McpDomainError(
        'AUTHENTICATION',
        'ERP credentials are not configured.',
        'Set ERP_USERNAME and ERP_PASSWORD in your MCP config env block.'
      )
    }
    const initResp = await this.rawFetch(`${this.baseUrl}/Account/LogOn`, { method: 'GET' })
    if (initResp.status >= 500) {
      throw new McpDomainError(
        'NETWORK',
        `ERP /Account/LogOn returned HTTP ${String(initResp.status)}.`
      )
    }
    const body = new URLSearchParams({
      userName: this.username,
      password: this.password,
      rememberMe: '1',
      usingAD: '0',
      returnUrl: ''
    }).toString()
    const loginResp = await this.rawFetch(`${this.baseUrl}/Account/LogOn`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body
    })
    await verifyLoginResponse(loginResp)
    this.authenticated = true
  }

  private async sendAuthenticated(
    opts: RawRequestOptions,
    headers: Record<string, string>
  ): Promise<Response> {
    await this.ensureAuthenticated()
    const qs = opts.params ? buildQueryString(opts.params) : ''
    const url = `${this.baseUrl}${opts.path}${qs}`
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const resp = await this.rawFetch(url, {
        method: opts.method,
        headers,
        ...(opts.formBody !== undefined ? { body: opts.formBody } : {})
      })
      if (isLoginRedirect(resp) || resp.status === 401 || resp.status === 403) {
        if (attempt === 0) {
          this.authenticated = false
          await this.ensureAuthenticated(true)
          continue
        }
        throw new McpDomainError('AUTHENTICATION', `ERP session expired calling ${opts.path}.`)
      }
      if (resp.status >= 400) {
        throw new McpDomainError(
          'NETWORK',
          `ERP ${opts.path} returned HTTP ${String(resp.status)}: ${(await resp.text()).slice(0, 220)}`
        )
      }
      return resp
    }
    throw new McpDomainError('AUTHENTICATION', `Authentication failed calling ${opts.path}.`)
  }

  async requestJson(opts: RawRequestOptions): Promise<unknown> {
    const headers: Record<string, string> = {
      Accept: opts.accept ?? 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest'
    }
    if (opts.formBody !== undefined) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8'
    }
    const resp = await this.sendAuthenticated(opts, headers)
    return parseErpJson(resp, opts.context)
  }

  private async followNonLoginRedirects(
    initial: Response,
    headers: Record<string, string>
  ): Promise<Response> {
    let resp = initial
    for (let hop = 0; hop < 5; hop += 1) {
      if (resp.status < 300 || resp.status >= 400 || isLoginRedirect(resp)) {
        return resp
      }
      const loc = resp.headers.get('location')
      if (!loc) {
        return resp
      }
      const nextUrl = new URL(loc, `${this.baseUrl}/`).href
      resp = await this.rawFetch(nextUrl, { method: 'GET', headers })
    }
    return resp
  }

  async requestRaw(opts: RawRequestOptions): Promise<RawHttpResult> {
    const headers: Record<string, string> = { Accept: opts.accept ?? '*/*' }
    if (opts.formBody !== undefined) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8'
    }
    let resp = await this.sendAuthenticated(opts, headers)
    if (opts.followRedirects) {
      resp = await this.followNonLoginRedirects(resp, headers)
    }
    const buffer = await resp.arrayBuffer()
    return {
      status: resp.status,
      contentType: resp.headers.get('content-type') ?? 'application/octet-stream',
      location: resp.headers.get('location'),
      bytes: new Uint8Array(buffer)
    }
  }
}
