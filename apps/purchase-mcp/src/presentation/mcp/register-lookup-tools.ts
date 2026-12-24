import { executeTool, READ_ONLY_ANNOTATIONS } from '@ihc/mcp-kit'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

import type { LookupUseCases } from '../../application'
import {
  checkConnectionOutput,
  inspectInvoicesOutput,
  lookupItemsOutput,
  lookupReferenceDataOutput,
  lookupSuppliersOutput,
  referenceKindSchema
} from './schemas'

function registerCheckConnection(server: McpServer, useCases: LookupUseCases): void {
  server.registerTool(
    'ihc_check_connection',
    {
      title: 'Check ERP Connection',
      description:
        'Verify ERP reachability, login session health, available branches, dry-run mode, and clinic default IDs without exposing credentials.',
      inputSchema: {},
      outputSchema: checkConnectionOutput,
      annotations: READ_ONLY_ANNOTATIONS
    },
    executeTool(() => useCases.checkConnection())
  )
}

function registerLookupSuppliers(server: McpServer, useCases: LookupUseCases): void {
  server.registerTool(
    'ihc_lookup_suppliers',
    {
      title: 'Lookup ERP Suppliers',
      description: [
        'Search active suppliers in live ERP by name, code, or exact supplierId.',
        'Set includeDefaults=true when narrowing to a single supplier to also fetch supplier-specific payment terms, discounts, and GL AP integration.'
      ].join(' '),
      inputSchema: {
        query: z.string().trim().optional().describe('Supplier name or code search text'),
        supplierId: z.number().int().positive().optional().describe('Exact ERP supplier Id'),
        includeDefaults: z
          .boolean()
          .optional()
          .describe('Also fetch ContactDefaults and ApGroupIntegration for the matched supplier'),
        branchId: z.number().int().positive().optional().describe('Branch Id override')
      },
      outputSchema: lookupSuppliersOutput,
      annotations: READ_ONLY_ANNOTATIONS
    },
    executeTool((args) => useCases.lookupSuppliers(args))
  )
}

function registerLookupItems(server: McpServer, useCases: LookupUseCases): void {
  server.registerTool(
    'ihc_lookup_items',
    {
      title: 'Lookup ERP Purchasable Items',
      description: [
        'Search active purchasable items in live ERP by name, code, or exact itemId (optionally scoped to a warehouse).',
        'Set includeUomsAndPrice=true when passing itemId or matching a single item to also retrieve active UOMs and the last purchase unit price.'
      ].join(' '),
      inputSchema: {
        query: z.string().trim().optional().describe('Item code or name search text'),
        itemId: z.number().int().positive().optional().describe('Exact ERP item Id'),
        warehouseId: z.number().int().positive().optional().describe('Optional warehouse filter'),
        onlyServiceItems: z.boolean().optional().describe('Restrict to service items'),
        onlyInventoryItems: z.boolean().optional().describe('Restrict to stock/inventory items'),
        includeUomsAndPrice: z
          .boolean()
          .optional()
          .describe('Fetch active UOMs and last purchase unit price for the matched item'),
        uomId: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('UOM Id to check last unit price for')
      },
      outputSchema: lookupItemsOutput,
      annotations: READ_ONLY_ANNOTATIONS
    },
    executeTool((args) => useCases.lookupItems(args))
  )
}

function registerLookupReferenceData(server: McpServer, useCases: LookupUseCases): void {
  server.registerTool(
    'ihc_lookup_reference_data',
    {
      title: 'Lookup ERP Reference Data',
      description:
        'Fetch live ERP lookup lists for branches, warehouses, recipients, departments, currencies, payment terms, AP integrations, purchase agents, box files, or invoice type defaults.',
      inputSchema: {
        kind: referenceKindSchema.describe('Reference dataset to fetch'),
        query: z.string().trim().optional().describe('Optional search filter text'),
        branchId: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('Branch Id (defaults to clinic branch)'),
        departmentId: z
          .number()
          .int()
          .nonnegative()
          .optional()
          .describe('Department filter for recipients'),
        invoiceTypeId: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('Invoice type Id for defaults')
      },
      outputSchema: lookupReferenceDataOutput,
      annotations: READ_ONLY_ANNOTATIONS
    },
    executeTool((args) => useCases.lookupReferenceData(args))
  )
}

function registerInspectInvoices(server: McpServer, useCases: LookupUseCases): void {
  server.registerTool(
    'ihc_inspect_invoices',
    {
      title: 'Inspect Live ERP Purchase Invoices',
      description: [
        'Query live ERP purchase invoices: use mode="list" to search recent invoices,',
        'mode="detail" with transactionId to inspect line items, or',
        'mode="duplicate_check" with supplierId + supplierInv to run ERP ValidateInvoiceRedundancy.'
      ].join(' '),
      inputSchema: {
        mode: z.enum(['list', 'detail', 'duplicate_check']).describe('Inspection mode'),
        supplierId: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('Supplier Id filter or duplicate check'),
        supplierInv: z.string().trim().optional().describe('Supplier paper invoice number'),
        boxFile: z.number().int().positive().optional().describe('BoxFile serial group filter'),
        transactionId: z.number().int().positive().optional().describe('Existing ERP invoice Id'),
        notes: z.string().trim().optional().describe('Notes text filter')
      },
      outputSchema: inspectInvoicesOutput,
      annotations: READ_ONLY_ANNOTATIONS
    },
    executeTool((args) => useCases.inspectInvoices(args))
  )
}

export function registerLookupTools(server: McpServer, useCases: LookupUseCases): void {
  registerCheckConnection(server, useCases)
  registerLookupSuppliers(server, useCases)
  registerLookupItems(server, useCases)
  registerLookupReferenceData(server, useCases)
  registerInspectInvoices(server, useCases)
}
