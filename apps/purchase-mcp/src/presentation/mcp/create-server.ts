import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

import type { InvoiceUseCases, LookupUseCases, PdfUseCases } from '../../application'
import { registerInvoiceTools } from './register-invoice-tools'
import { registerLookupTools } from './register-lookup-tools'
import { registerIhcPrompts } from './register-prompts'
import { registerIhcResources } from './register-resources'

export interface IhcPurchaseMcpDependencies {
  readonly lookups: LookupUseCases
  readonly invoices: InvoiceUseCases
  readonly pdfs: PdfUseCases
}

const SERVER_INSTRUCTIONS = [
  'Stateless ERP Purchase Invoice MCP server for looking up ERP data, validating totals, managing IHC Purchase Invoices, and downloading official invoice/receipt PDFs.',
  'Workflow rules:',
  '1. Resolve real ERP IDs first via ihc_lookup_suppliers, ihc_lookup_items, and ihc_lookup_reference_data (or the ihc://defaults resource). Never invent IDs.',
  '2. Call ihc_preview_purchase_invoice to calculate exact ERP totals, check duplicate supplier invoice numbers, expiry/shelf-life rules, and price anomalies.',
  '3. Present a clear markdown preview table to the coworker and STOP for explicit approval before calling ihc_create_purchase_invoice or ihc_update_purchase_invoice with confirm=true.',
  '4. After registration, offer to download the Purchase Invoice PDF and/or linked Inventory Receipt PDF via ihc_download_invoice_pdf (fr, ar, or en).',
  '5. Inspect existing invoices via ihc_inspect_invoices before editing or deleting. Only invoke ihc_delete_purchase_invoice (destructive) on explicit user request.'
].join('\n')

export function createIhcPurchaseMcpServer(deps: IhcPurchaseMcpDependencies): McpServer {
  const server = new McpServer(
    { name: 'ihc-purchase', version: '0.1.0' },
    { instructions: SERVER_INSTRUCTIONS }
  )

  registerLookupTools(server, deps.lookups)
  registerInvoiceTools(server, deps.invoices, deps.pdfs)
  registerIhcResources(server, deps.lookups)
  registerIhcPrompts(server)

  return server
}
