import type { PurchaseInvoice, ValidationIssue } from '../../domain'
import { checkPriceVarianceWarning, isoToDmy, McpDomainError } from '../../domain'
import type { IErpGateway } from '../ports'
import type { CreateInvoiceInput, PreviewInvoiceResult, PreviewLineSummary } from './invoices'

export async function runLiveValidationChecks(
  erp: IErpGateway,
  invoice: PurchaseInvoice,
  out: { errors: ValidationIssue[]; warnings: ValidationIssue[]; checks: string[] }
): Promise<void> {
  if (invoice.supplierId && invoice.supplierInv.trim().length > 0) {
    try {
      const dup = await erp.validateInvoiceRedundancy({
        supplierId: invoice.supplierId,
        supplierInv: invoice.supplierInv.trim()
      })
      out.checks.push('ValidateInvoiceRedundancy')
      if (!dup.isUnique) {
        out.errors.push({
          severity: 'error',
          code: 'duplicate_supplier_invoice',
          field: 'supplierInv',
          lineNumber: null,
          message:
            dup.message ||
            `Supplier invoice "${invoice.supplierInv}" already exists for supplier ${String(invoice.supplierId)}.`
        })
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      out.warnings.push({
        severity: 'warning',
        code: 'live_redundancy_check_skipped',
        field: 'supplierInv',
        lineNumber: null,
        message: `Live duplicate check skipped: ${msg}`
      })
    }
  }
  await checkLinePriceAnomalies(erp, invoice, out)
}

export async function checkLinePriceAnomalies(
  erp: IErpGateway,
  invoice: PurchaseInvoice,
  out: { warnings: ValidationIssue[]; checks: string[] }
): Promise<void> {
  let fetchedLive = false
  for (const line of invoice.lines) {
    if (line.status === 'deleted') {
      continue
    }
    let lastPrice = line.lastUnitPrice
    if (lastPrice === null && line.itemId && line.uomId) {
      try {
        lastPrice = await erp.getItemLastUnitPrice({ itemId: line.itemId, uomId: line.uomId })
        fetchedLive = true
      } catch {
        break
      }
    }
    const warning = checkPriceVarianceWarning(line, lastPrice)
    if (warning) {
      out.warnings.push(warning)
    }
  }
  if (fetchedLive) {
    out.checks.push('GetItemLastUnitPrice')
  }
}

export function buildValidationPreview(invoice: PurchaseInvoice): PreviewInvoiceResult['preview'] {
  const lines: PreviewLineSummary[] = invoice.lines.map((line) => ({
    lineNumber: line.lineNumber,
    itemId: line.itemId,
    itemCode: line.itemCode,
    itemName: line.itemName,
    uomId: line.uomId,
    uomName: line.uomName,
    warehouseId: line.warehouseId ?? invoice.warehouseId,
    recipientId: line.recipientId ?? invoice.recipientId,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    salesTaxPercent: line.salesTaxPercent,
    totalPrice: line.computed.totalPrice,
    salesTax: line.computed.salesTax,
    net: line.computed.net,
    expiryDate: line.expiryDate,
    batch: line.batch,
    lott: line.lott
  }))
  return {
    supplierId: invoice.supplierId,
    supplierName: invoice.supplierName,
    supplierInv: invoice.supplierInv,
    poNumberManual: invoice.poNumberManual,
    invoiceDate: invoice.invoiceDate,
    invoiceDateDmy: isoToDmy(invoice.invoiceDate),
    invoiceDueDate: invoice.invoiceDueDate ?? invoice.invoiceDate,
    branchId: invoice.branchId,
    boxFile: invoice.boxFile,
    warehouseId: invoice.warehouseId,
    recipientId: invoice.recipientId,
    lines
  }
}

export function assertCreateGuards(input: CreateInvoiceInput): void {
  if (!input.confirm) {
    throw new McpDomainError(
      'VALIDATION',
      'Submission blocked: confirm must be true only after explicit user approval.',
      'Call ihc_preview_purchase_invoice, present the totals and warnings to the user, and ask for confirmation first.'
    )
  }
  if (input.createInventoryDoc && (!input.inventoryBoxFile || input.inventoryBoxFile <= 0)) {
    throw new McpDomainError(
      'VALIDATION',
      'inventoryBoxFile (positive integer) is required when createInventoryDoc is true.'
    )
  }
}

export function assertNoValidationErrors(errors: readonly ValidationIssue[]): void {
  if (errors.length === 0) {
    return
  }
  const summary = errors.map((e) => `${e.code}: ${e.message}`).join('; ')
  throw new McpDomainError(
    'VALIDATION',
    `Invoice failed validation (${String(errors.length)} error(s)): ${summary}`,
    'Resolve the listed validation errors and run ihc_preview_purchase_invoice again.'
  )
}

export async function maybeCreateInventoryReceipt(
  erp: IErpGateway,
  invoice: PurchaseInvoice,
  params: { transId: number | null; input: CreateInvoiceInput; receiptDateIso: string }
): Promise<{ created: boolean; message: string | null }> {
  if (
    !params.input.createInventoryDoc ||
    params.transId === null ||
    !params.input.inventoryBoxFile
  ) {
    return { created: false, message: null }
  }
  try {
    const res = await erp.createInventoryDocument({
      transId: params.transId,
      branchId: invoice.branchId,
      fileNum: params.input.inventoryBoxFile,
      receiptDateIso: params.receiptDateIso,
      docNum: params.input.inventoryDocNum
    })
    return { created: res.status, message: res.message }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error)
    return { created: false, message: `Inventory receipt creation failed: ${msg}` }
  }
}
