import { z } from 'zod'

import { invoiceTotalsOutput } from './schemas'

export const invoiceLineInputSchema = z.object({
  detailId: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe('Existing ERP detail line Id when updating/deleting a line; omit or 0 for new rows'),
  status: z
    .enum(['newRow', 'edited', 'deleted', ''])
    .optional()
    .describe(
      'Line operation for updates: newRow (default when detailId=0), edited (default when detailId>0), deleted (remove existing detailId), or empty string (unchanged)'
    ),
  itemId: z.number().int().positive().nullable().optional().describe('ERP item Id'),
  itemCode: z.string().optional(),
  itemName: z.string().optional(),
  isExpired: z.boolean().optional(),
  expiredPeriod: z.number().int().nullable().optional(),
  expiredPeriodCategory: z.string().nullable().optional(),
  uomId: z.number().int().positive().nullable().optional().describe('ERP UOM Id'),
  uomName: z.string().optional(),
  warehouseId: z.number().int().positive().nullable().optional(),
  warehouseName: z.string().optional(),
  recipientId: z.number().int().positive().nullable().optional(),
  recipientName: z.string().optional(),
  quantity: z
    .number()
    .positive()
    .optional()
    .describe('Purchased quantity (> 0; omit only when status="deleted")'),
  unitPrice: z
    .number()
    .min(0)
    .optional()
    .describe('Unit purchase price before VAT/discounts (omit only when status="deleted")'),
  lastUnitPrice: z.number().nullable().optional(),
  unitRetailPrice: z.number().nullable().optional(),
  cashDiscountPercent: z.number().min(0).max(100).optional(),
  seasonalDiscountPercent: z.number().min(0).max(100).optional(),
  quantityDiscountPercent: z.number().min(0).max(100).optional(),
  specialDiscountPercent: z.number().min(0).max(100).optional(),
  salesTaxPercent: z.number().min(0).max(100).optional().describe('VAT/TVA rate (e.g. 19 or 9)'),
  addRatioTaxPercent: z.number().min(0).max(100).optional(),
  withholdTaxPercent: z.number().min(0).max(100).optional(),
  batch: z.string().optional(),
  lott: z.string().optional(),
  expiryDate: z.string().nullable().optional().describe('YYYY-MM-DD or dd/MM/yyyy'),
  bonusQuantity: z.number().min(0).nullable().optional(),
  quantityBeforeBonus: z.number().min(0).nullable().optional(),
  quantityBonusPercent: z.number().min(0).nullable().optional(),
  poDetailId: z.number().int().positive().nullable().optional(),
  notes: z.string().optional()
})

export const purchaseInvoiceBaseInputSchema = {
  supplierId: z.number().int().positive().nullable().optional().describe('ERP Supplier Id'),
  supplierName: z.string().optional(),
  supplierInv: z.string().optional().describe('Paper supplier invoice number'),
  invoiceDate: z.string().optional().describe('YYYY-MM-DD or dd/MM/yyyy (defaults to today)'),
  invoiceDueDate: z.string().nullable().optional().describe('YYYY-MM-DD or dd/MM/yyyy'),
  poNumberManual: z.string().optional(),
  specialNumber: z.string().optional(),
  boxNumber: z.string().optional(),
  boxFile: z.number().int().positive().optional().describe('ERP BoxFile serial group'),
  branchId: z.number().int().positive().optional(),
  invoiceTypeId: z.number().int().positive().optional(),
  purchaseAgentId: z.number().int().positive().optional(),
  paymentTermId: z.number().int().positive().nullable().optional(),
  integrationId: z.number().int().positive().nullable().optional(),
  departmentId: z.number().int().positive().nullable().optional(),
  warehouseId: z.number().int().positive().nullable().optional(),
  warehouseName: z.string().optional(),
  recipientId: z.number().int().positive().nullable().optional(),
  recipientName: z.string().optional(),
  currencyId: z.number().int().positive().optional(),
  currencyRate: z.number().positive().optional(),
  mainCurrencyRate: z.number().positive().optional(),
  cumulativeDiscount: z.boolean().optional(),
  salesTaxAfterDiscount: z.boolean().optional(),
  withholdTaxAfterDiscount: z.boolean().optional(),
  masterNotes: z.string().optional(),
  lines: z.array(invoiceLineInputSchema).min(1).describe('One or more invoice line items')
}

export const validationIssueOutput = z.object({
  severity: z.enum(['error', 'warning']),
  code: z.string(),
  field: z.string(),
  message: z.string(),
  lineNumber: z.number().int().nullable()
})

export const previewLineSummaryOutput = z.object({
  lineNumber: z.number().int(),
  itemId: z.number().int().nullable(),
  itemCode: z.string(),
  itemName: z.string(),
  uomId: z.number().int().nullable(),
  uomName: z.string(),
  warehouseId: z.number().int().nullable(),
  recipientId: z.number().int().nullable(),
  quantity: z.number(),
  unitPrice: z.number(),
  salesTaxPercent: z.number(),
  totalPrice: z.number(),
  salesTax: z.number(),
  net: z.number(),
  expiryDate: z.string().nullable(),
  batch: z.string(),
  lott: z.string()
})

export const previewInvoiceOutput = z.object({
  isValid: z.boolean(),
  readyToSubmit: z.boolean(),
  errors: z.array(validationIssueOutput),
  warnings: z.array(validationIssueOutput),
  liveChecksPerformed: z.array(z.string()),
  totals: invoiceTotalsOutput,
  preview: z.object({
    supplierId: z.number().int().nullable(),
    supplierName: z.string(),
    supplierInv: z.string(),
    poNumberManual: z.string(),
    invoiceDate: z.string(),
    invoiceDateDmy: z.string(),
    invoiceDueDate: z.string(),
    branchId: z.number().int(),
    boxFile: z.number().int(),
    warehouseId: z.number().int().nullable(),
    recipientId: z.number().int().nullable(),
    lines: z.array(previewLineSummaryOutput)
  })
})

export const createInvoiceOutput = z.object({
  created: z.boolean(),
  dryRun: z.boolean(),
  needsExpiryOverride: z.boolean(),
  erpTransId: z.number().int().nullable(),
  message: z.string(),
  inventoryDocCreated: z.boolean(),
  inventoryDocMessage: z.string().nullable(),
  formFieldCount: z.number().int().optional(),
  endpoint: z.string().optional(),
  warnings: z.array(validationIssueOutput),
  totals: invoiceTotalsOutput
})

export const updateInvoiceOutput = z.object({
  updated: z.boolean(),
  dryRun: z.boolean(),
  needsExpiryOverride: z.boolean(),
  erpTransId: z.number().int(),
  message: z.string(),
  formFieldCount: z.number().int().optional(),
  endpoint: z.string().optional(),
  warnings: z.array(validationIssueOutput),
  totals: invoiceTotalsOutput
})

export const deleteInvoiceOutput = z.object({
  deleted: z.boolean(),
  dryRun: z.boolean(),
  erpTransId: z.number().int(),
  message: z.string(),
  endpoint: z.string().optional()
})

export const pdfDocumentTypeSchema = z.enum(['invoice', 'inventory_receipt'])
export const reportLanguageSchema = z.enum(['fr', 'ar', 'en'])

export const downloadInvoicePdfOutput = z.object({
  documentType: pdfDocumentTypeSchema,
  language: reportLanguageSchema,
  recordId: z.number().int(),
  savedPath: z.string(),
  filename: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  contentType: z.string()
})
