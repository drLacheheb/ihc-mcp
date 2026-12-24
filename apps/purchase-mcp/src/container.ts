import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

import {
  createInvoiceUseCases,
  createLookupUseCases,
  createPdfUseCases,
  type IErpGateway,
  type ILocalFileGateway
} from './application'
import { HttpErpGateway, NodeLocalFileGateway, type RuntimeConfig } from './infrastructure'
import { createIhcPurchaseMcpServer } from './presentation/mcp'

export interface ContainerOverrides {
  readonly erp?: IErpGateway | undefined
  readonly files?: ILocalFileGateway | undefined
}

export function buildIhcPurchaseMcpServer(
  config: RuntimeConfig,
  overrides: ContainerOverrides = {}
): McpServer {
  const erp =
    overrides.erp ??
    new HttpErpGateway({
      baseUrl: config.baseUrl,
      username: config.username,
      password: config.password,
      dryRun: config.dryRun,
      timeoutMs: config.timeoutMs
    })
  const files = overrides.files ?? new NodeLocalFileGateway()

  return createIhcPurchaseMcpServer({
    lookups: createLookupUseCases({ erp, defaults: config.defaults }),
    invoices: createInvoiceUseCases({ erp, defaults: config.defaults }),
    pdfs: createPdfUseCases({ erp, files })
  })
}
