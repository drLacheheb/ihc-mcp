import type {
  InvoiceTotals,
  PurchaseInvoice,
  PurchaseInvoiceInput,
  ValidationIssue
} from '../../domain'
import {
  buildPurchaseInvoice,
  buildPurchaseInvoiceFormPairs,
  McpDomainError,
  validateInvoiceLocally
} from '../../domain'
import { assertNoValidationErrors, checkLinePriceAnomalies } from './invoice-helpers'
import type { InvoiceUseCasesDeps } from './invoices'

export interface UpdateInvoiceInput extends PurchaseInvoiceInput {
  readonly transactionId: number
  readonly confirm: boolean
  readonly runLiveChecks?: boolean | undefined
  readonly continueOnExpiryWarning?: boolean | undefined
}

export interface UpdateInvoiceResult {
  readonly updated: boolean
  readonly dryRun: boolean
  readonly needsExpiryOverride: boolean
  readonly erpTransId: number
  readonly message: string
  readonly formFieldCount?: number | undefined
  readonly endpoint?: string | undefined
  readonly warnings: ValidationIssue[]
  readonly totals: InvoiceTotals
}

export interface DeleteInvoiceInput {
  readonly transactionId: number
  readonly confirm: boolean
}

export interface DeleteInvoiceResult {
  readonly deleted: boolean
  readonly dryRun: boolean
  readonly erpTransId: number
  readonly message: string
  readonly endpoint?: string | undefined
}

async function assertInvoiceEditable(
  deps: InvoiceUseCasesDeps,
  transactionId: number,
  action: 'update' | 'delete'
): Promise<void> {
  if (!deps.erp.isConfigured) {
    return
  }
  const posted = await deps.erp.isInvoicePosted(transactionId)
  if (posted) {
    throw new McpDomainError(
      'CONFLICT',
      `Purchase invoice ${String(transactionId)} is already GL-posted and cannot be ${action === 'update' ? 'updated' : 'deleted'}.`,
      'Reverse GL posting in ERP first or create an adjustment/credit transaction instead.'
    )
  }
}

function buildUpdateDryRun(
  transactionId: number,
  invoice: PurchaseInvoice,
  options: { baseUrl: string; continueToSave: boolean; warnings: ValidationIssue[] }
): UpdateInvoiceResult {
  const pairs = buildPurchaseInvoiceFormPairs(
    { ...invoice, transactionId },
    { oper: 'edit', continueToSave: options.continueToSave }
  )
  return {
    updated: false,
    dryRun: true,
    needsExpiryOverride: false,
    erpTransId: transactionId,
    message: 'ERP_DRY_RUN=true: validated and serialized update payload without modifying ERP.',
    formFieldCount: pairs.length,
    endpoint: `${options.baseUrl}/APTransaction/APInvoiceMasterEditDataRefactor?id=${String(transactionId)}`,
    warnings: options.warnings,
    totals: invoice.totals
  }
}

function mapUpdateResponse(
  input: UpdateInvoiceInput,
  invoice: PurchaseInvoice,
  params: {
    res: { status: boolean; transId: number | null; message: string; haveRight: boolean }
    continueToSave: boolean
    warnings: ValidationIssue[]
  }
): UpdateInvoiceResult {
  if (!params.res.status) {
    if (params.res.haveRight && !params.continueToSave) {
      return {
        updated: false,
        dryRun: false,
        needsExpiryOverride: true,
        erpTransId: input.transactionId,
        message: params.res.message,
        warnings: params.warnings,
        totals: invoice.totals
      }
    }
    throw new McpDomainError(
      'VALIDATION',
      `ERP rejected purchase invoice update: ${params.res.message}`,
      'Inspect the invoice via ihc_inspect_invoices (mode="detail") and verify line statuses and permissions.'
    )
  }
  return {
    updated: true,
    dryRun: false,
    needsExpiryOverride: false,
    erpTransId: params.res.transId ?? input.transactionId,
    message: params.res.message || 'Purchase invoice updated successfully.',
    warnings: params.warnings,
    totals: invoice.totals
  }
}

export async function executeUpdate(
  deps: InvoiceUseCasesDeps,
  input: UpdateInvoiceInput
): Promise<UpdateInvoiceResult> {
  if (!input.confirm) {
    throw new McpDomainError(
      'VALIDATION',
      'Update blocked: confirm must be true only after explicit user approval.',
      'Show the planned changes and ihc_preview_purchase_invoice totals to the user first.'
    )
  }
  await assertInvoiceEditable(deps, input.transactionId, 'update')
  const invoice = buildPurchaseInvoice(input, deps.defaults)
  const { errors, warnings } = validateInvoiceLocally(invoice)
  if ((input.runLiveChecks ?? true) && deps.erp.isConfigured) {
    await checkLinePriceAnomalies(deps.erp, invoice, { warnings, checks: [] })
  }
  assertNoValidationErrors(errors)
  const continueToSave = input.continueOnExpiryWarning ?? false
  if (deps.erp.dryRun) {
    return buildUpdateDryRun(input.transactionId, invoice, {
      baseUrl: deps.erp.baseUrl,
      continueToSave,
      warnings
    })
  }
  const res = await deps.erp.updatePurchaseInvoice({
    transactionId: input.transactionId,
    invoice,
    continueToSave
  })
  return mapUpdateResponse(input, invoice, { res, continueToSave, warnings })
}

export async function executeDelete(
  deps: InvoiceUseCasesDeps,
  input: DeleteInvoiceInput
): Promise<DeleteInvoiceResult> {
  if (!input.confirm) {
    throw new McpDomainError(
      'VALIDATION',
      'Deletion blocked: confirm must be true only after explicit user approval.',
      'Inspect the invoice via ihc_inspect_invoices and get explicit user confirmation before deleting.'
    )
  }
  await assertInvoiceEditable(deps, input.transactionId, 'delete')
  if (deps.erp.dryRun) {
    return {
      deleted: false,
      dryRun: true,
      erpTransId: input.transactionId,
      message: 'ERP_DRY_RUN=true: verified delete request without modifying live ERP.',
      endpoint: `${deps.erp.baseUrl}/APTransaction/APInvoiceMasterEditDataRefactor`
    }
  }
  const res = await deps.erp.deletePurchaseInvoice(input.transactionId)
  if (!res.status) {
    throw new McpDomainError(
      'VALIDATION',
      `ERP rejected purchase invoice deletion: ${res.message}`,
      'Verify user PurchaseInvoice.Delete permission and that the invoice has no posted inventory or fixed-asset links.'
    )
  }
  return {
    deleted: true,
    dryRun: false,
    erpTransId: input.transactionId,
    message: res.message
  }
}
