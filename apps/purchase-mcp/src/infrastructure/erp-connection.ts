import { asArray, type ErpHttpSession } from '@ihc/erp-core/http'

import type { ErpConnectionStatus } from '../application'
import { mapLookupOption } from './purchase-mappers'

function buildStatus(
  session: ErpHttpSession,
  dryRun: boolean,
  overrides: Partial<ErpConnectionStatus>
): ErpConnectionStatus {
  return {
    baseUrl: session.baseUrl,
    credentialsConfigured: session.isConfigured,
    username: session.username || null,
    dryRun,
    reachable: false,
    authenticated: false,
    loginPageStatus: null,
    branches: [],
    error: null,
    ...overrides
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export async function probeErpConnection(
  session: ErpHttpSession,
  dryRun: boolean
): Promise<ErpConnectionStatus> {
  let loginPageStatus: number
  try {
    const probe = await session.rawFetch(`${session.baseUrl}/Account/LogOn`, { method: 'GET' })
    loginPageStatus = probe.status
  } catch (error: unknown) {
    return buildStatus(session, dryRun, { error: errorText(error) })
  }
  if (!session.isConfigured) {
    return buildStatus(session, dryRun, {
      reachable: loginPageStatus < 500,
      loginPageStatus,
      error: 'ERP_USERNAME / ERP_PASSWORD not set; configure credentials in your MCP config.'
    })
  }
  try {
    await session.ensureAuthenticated(true)
    const raw = await session.requestJson({
      method: 'GET',
      path: '/Lookup2/BranchesList',
      params: { text: '' },
      context: 'Lookup2/BranchesList'
    })
    return buildStatus(session, dryRun, {
      reachable: true,
      authenticated: true,
      loginPageStatus,
      branches: asArray(raw).map(mapLookupOption)
    })
  } catch (error: unknown) {
    return buildStatus(session, dryRun, {
      reachable: loginPageStatus < 500,
      loginPageStatus,
      error: errorText(error)
    })
  }
}
