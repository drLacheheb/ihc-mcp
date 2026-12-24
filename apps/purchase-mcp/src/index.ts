import process from 'node:process'

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

import { buildIhcPurchaseMcpServer } from './container'
import { readRuntimeConfig } from './infrastructure'

async function main(): Promise<void> {
  const config = readRuntimeConfig(process.env)
  const server = buildIhcPurchaseMcpServer(config)
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main().catch((error: unknown) => {
  console.error('ERP Purchase MCP server failed:', error)
  process.exit(1)
})
