import {
  DESTRUCTIVE_ANNOTATIONS,
  executeTool,
  IDEMPOTENT_WRITE_ANNOTATIONS,
  READ_ONLY_ANNOTATIONS,
  WRITE_ANNOTATIONS
} from '@ihc/mcp-kit'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

import type { InvoiceUseCases, PdfUseCases } from '../../application'
import {
  createInvoiceOutput,
  deleteInvoiceOutput,
  downloadInvoicePdfOutput,
  pdfDocumentTypeSchema,
  previewInvoiceOutput,
  purchaseInvoiceBaseInputSchema,
  reportLanguageSchema,
  updateInvoiceOutput
} from './invoice-schemas'

const previewInvoiceInputSchema = {
  ...purchaseInvoiceBaseInputSchema,
  runLiveChecks: z
    .boolean()
    .optional()
    .describe('Run live ERP duplicate-invoice and last-unit-price checks (default true)')
}

const createInvoiceInputSchema = {
  ...purchaseInvoiceBaseInputSchema,
  confirm: z
    .boolean()
    .describe('Must be true ONLY after explicit coworker approval of the preview totals/warnings'),
  runLiveChecks: z
    .boolean()
    .optional()
    .describe(
      'Run live ERP duplicate-invoice and last-unit-price checks before submit (default true)'
    ),
  continueOnExpiryWarning: z
    .boolean()
    .optional()
    .describe('Set true only after user approves an ERP short shelf-life warning'),
  createInventoryDoc: z
    .boolean()
    .optional()
    .describe('Also create linked ERP inventory receipt document after saving'),
  inventoryBoxFile: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('Inventory receipt BoxFile (required when createInventoryDoc=true)'),
  inventoryDocNum: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('Optional inventory document number if AutoSerial is disabled'),
  receiptDate: z
    .string()
    .trim()
    .optional()
    .describe('Optional receipt date in YYYY-MM-DD or dd/MM/yyyy (defaults to invoiceDate)')
}

const updateInvoiceInputSchema = {
  ...purchaseInvoiceBaseInputSchema,
  transactionId: z
    .number()
    .int()
    .positive()
    .describe('Existing ERP Purchase Invoice Id (from ihc_inspect_invoices)'),
  confirm: z
    .boolean()
    .describe('Must be true ONLY after explicit coworker approval of the planned update'),
  runLiveChecks: z
    .boolean()
    .optional()
    .describe('Run live last-unit-price anomaly checks before update (default true)'),
  continueOnExpiryWarning: z
    .boolean()
    .optional()
    .describe('Set true only after user approves an ERP short shelf-life warning')
}

function registerPreviewInvoice(server: McpServer, invoices: InvoiceUseCases): void {
  server.registerTool(
    'ihc_preview_purchase_invoice',
    {
      title: 'Validate and Preview Purchase Invoice Totals',
      description: [
        'Statelessly apply clinic defaults, calculate exact ERP line and invoice totals, and check required IDs, expiry/shelf-life rules, live duplicate supplier invoice number, and >25% price anomalies.',
        'Always call this first and show the preview table to the coworker before calling ihc_create_purchase_invoice or ihc_update_purchase_invoice.'
      ].join(' '),
      inputSchema: previewInvoiceInputSchema,
      outputSchema: previewInvoiceOutput,
      annotations: READ_ONLY_ANNOTATIONS
    },
    executeTool((args) => invoices.previewInvoice(args))
  )
}

function registerCreateInvoice(server: McpServer, invoices: InvoiceUseCases): void {
  server.registerTool(
    'ihc_create_purchase_invoice',
    {
      title: 'Create Purchase Invoice in Live ERP',
      description: [
        'Validate and submit a new Purchase Invoice directly to live ERP via POST /APTransaction/APInvoiceMasterEditDataRefactor (oper="add").',
        'ALWAYS preview totals via ihc_preview_purchase_invoice and get explicit coworker approval before calling with confirm=true.',
        'Respects ERP_DRY_RUN=true (validates and serializes without posting).'
      ].join(' '),
      inputSchema: createInvoiceInputSchema,
      outputSchema: createInvoiceOutput,
      annotations: WRITE_ANNOTATIONS
    },
    executeTool((args) => invoices.createInvoice(args))
  )
}

function registerUpdateInvoice(server: McpServer, invoices: InvoiceUseCases): void {
  server.registerTool(
    'ihc_update_purchase_invoice',
    {
      title: 'Update Existing Unposted Purchase Invoice in Live ERP',
      description: [
        'Update an existing unposted Purchase Invoice (oper="edit") by transactionId.',
        'Inspect existing lines first via ihc_inspect_invoices (mode="detail") to obtain each line detailId.',
        'Mark added lines status="newRow", changed lines status="edited" (with detailId), removed lines status="deleted" (with detailId), and unchanged lines status="".',
        'ERP forbids changing itemId, uomId, or warehouseId on an existing detailId — delete the old detailId and add a newRow instead. Blocks GL-posted invoices and respects ERP_DRY_RUN=true.'
      ].join(' '),
      inputSchema: updateInvoiceInputSchema,
      outputSchema: updateInvoiceOutput,
      annotations: WRITE_ANNOTATIONS
    },
    executeTool((args) => invoices.updateInvoice(args))
  )
}

function registerDeleteInvoice(server: McpServer, invoices: InvoiceUseCases): void {
  server.registerTool(
    'ihc_delete_purchase_invoice',
    {
      title: 'Delete Unposted Purchase Invoice in Live ERP',
      description: [
        'Permanently delete an unposted Purchase Invoice from live ERP (oper="del") by transactionId.',
        'Checks IsPostedApInvoice first to block GL-posted invoices; ERP also enforces PurchaseInvoice.Delete permission, open fiscal period, and no posted inventory/fixed-asset links.',
        'ONLY call after explicit coworker confirmation with confirm=true. Respects ERP_DRY_RUN=true.'
      ].join(' '),
      inputSchema: {
        transactionId: z
          .number()
          .int()
          .positive()
          .describe('Existing ERP Purchase Invoice Id to delete'),
        confirm: z
          .boolean()
          .describe('Must be true ONLY after explicit coworker approval to permanently delete')
      },
      outputSchema: deleteInvoiceOutput,
      annotations: DESTRUCTIVE_ANNOTATIONS
    },
    executeTool((args) => invoices.deleteInvoice(args))
  )
}

const downloadInvoicePdfInputSchema = {
  documentType: pdfDocumentTypeSchema.describe(
    'invoice (Purchase Invoice PDF) or inventory_receipt (linked warehouse receipt PDF)'
  ),
  transactionId: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      'ERP Purchase Invoice Id (required for invoice; optional for inventory_receipt to auto-resolve)'
    ),
  inventoryTransactionId: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('Direct ERP Inventory Receipt Id when documentType="inventory_receipt"'),
  language: reportLanguageSchema
    .optional()
    .describe('Report language template: fr (default), ar, or en'),
  outputDir: z
    .string()
    .trim()
    .min(1)
    .describe('Local directory where the PDF file should be saved (supports ~/)'),
  filename: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe('Optional filename override (defaults to purchase-invoice-<id>-<lang>.pdf)')
}

function registerDownloadInvoicePdf(server: McpServer, pdfs: PdfUseCases): void {
  server.registerTool(
    'ihc_download_invoice_pdf',
    {
      title: 'Download Purchase Invoice or Inventory Receipt PDF',
      description: [
        'Download an official ERP PDF report and save it to outputDir: documentType="invoice" (APInvoices) or documentType="inventory_receipt" (InventoryDocumentSpecific).',
        'For inventory_receipt, pass either inventoryTransactionId directly or the Purchase Invoice transactionId to auto-resolve the linked receipt.',
        'Supports language="fr" (default), "ar", or "en". Verifies %PDF- header before writing.'
      ].join(' '),
      inputSchema: downloadInvoicePdfInputSchema,
      outputSchema: downloadInvoicePdfOutput,
      annotations: IDEMPOTENT_WRITE_ANNOTATIONS
    },
    executeTool((args) => pdfs.downloadInvoicePdf(args))
  )
}

export function registerInvoiceTools(
  server: McpServer,
  invoices: InvoiceUseCases,
  pdfs: PdfUseCases
): void {
  registerPreviewInvoice(server, invoices)
  registerCreateInvoice(server, invoices)
  registerUpdateInvoice(server, invoices)
  registerDeleteInvoice(server, invoices)
  registerDownloadInvoicePdf(server, pdfs)
}
