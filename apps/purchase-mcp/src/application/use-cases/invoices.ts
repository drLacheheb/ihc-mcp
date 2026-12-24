import type {
  ClinicDefaults,
  InvoiceTotals,
  PurchaseInvoice,
  PurchaseInvoiceInput,
  ValidationIssue
} from '../../domain'
import {
  buildPurchaseInvoice,
  buildPurchaseInvoiceFormPairs,
  McpDomainError,
  normalizeIsoDate,
  validateInvoiceLocally
} from '../../domain'
import type { IErpGateway } from '../ports'
import {
  assertCreateGuards,
  assertNoValidationErrors,
  buildValidationPreview,
  maybeCreateInventoryReceipt,
  runLiveValidationChecks
} from './invoice-helpers'
import {
  type DeleteInvoiceInput,
  type DeleteInvoiceResult,
  executeDelete,
  executeUpdate,
  type UpdateInvoiceInput,
  type UpdateInvoiceResult
} from './invoice-mutations'

export interface PreviewInvoiceInput extends PurchaseInvoiceInput {
  readonly runLiveChecks?: boolean | undefined
}

export interface PreviewLineSummary {
  readonly lineNumber: number
  readonly itemId: number | null
  readonly itemCode: string
  readonly itemName: string
  readonly uomId: number | null
  readonly uomName: string
  readonly warehouseId: number | null
  readonly recipientId: number | null
  readonly quantity: number
  readonly unitPrice: number
  readonly salesTaxPercent: number
  readonly totalPrice: number
  readonly salesTax: number
  readonly net: number
  readonly expiryDate: string | null
  readonly batch: string
  readonly lott: string
}

export interface PreviewInvoiceResult {
  readonly isValid: boolean
  readonly readyToSubmit: boolean
  readonly errors: ValidationIssue[]
  readonly warnings: ValidationIssue[]
  readonly liveChecksPerformed: string[]
  readonly totals: InvoiceTotals
  readonly preview: {
    readonly supplierId: number | null
    readonly supplierName: string
    readonly supplierInv: string
    readonly poNumberManual: string
    readonly invoiceDate: string
    readonly invoiceDateDmy: string
    readonly invoiceDueDate: string
    readonly branchId: number
    readonly boxFile: number
    readonly warehouseId: number | null
    readonly recipientId: number | null
    readonly lines: PreviewLineSummary[]
  }
}

export interface CreateInvoiceInput extends PurchaseInvoiceInput {
  readonly confirm: boolean
  readonly runLiveChecks?: boolean | undefined
  readonly continueOnExpiryWarning?: boolean | undefined
  readonly createInventoryDoc?: boolean | undefined
  readonly inventoryBoxFile?: number | undefined
  readonly inventoryDocNum?: number | undefined
  readonly receiptDate?: string | undefined
}

export interface CreateInvoiceResult {
  readonly created: boolean
  readonly dryRun: boolean
  readonly needsExpiryOverride: boolean
  readonly erpTransId: number | null
  readonly message: string
  readonly inventoryDocCreated: boolean
  readonly inventoryDocMessage: string | null
  readonly formFieldCount?: number | undefined
  readonly endpoint?: string | undefined
  readonly warnings: ValidationIssue[]
  readonly totals: InvoiceTotals
}

export interface InvoiceUseCases {
  previewInvoice: (input: PreviewInvoiceInput) => Promise<PreviewInvoiceResult>
  createInvoice: (input: CreateInvoiceInput) => Promise<CreateInvoiceResult>
  updateInvoice: (input: UpdateInvoiceInput) => Promise<UpdateInvoiceResult>
  deleteInvoice: (input: DeleteInvoiceInput) => Promise<DeleteInvoiceResult>
}

export interface InvoiceUseCasesDeps {
  readonly erp: IErpGateway
  readonly defaults: ClinicDefaults
}

async function validateInvoice(
  deps: InvoiceUseCasesDeps,
  invoice: PurchaseInvoice,
  runLiveChecks: boolean
): Promise<{
  errors: ValidationIssue[]
  warnings: ValidationIssue[]
  liveChecksPerformed: string[]
}> {
  const { errors, warnings } = validateInvoiceLocally(invoice)
  const liveChecksPerformed: string[] = []
  if (runLiveChecks && deps.erp.isConfigured) {
    await runLiveValidationChecks(deps.erp, invoice, {
      errors,
      warnings,
      checks: liveChecksPerformed
    })
  }
  return { errors, warnings, liveChecksPerformed }
}

async function executePreview(
  deps: InvoiceUseCasesDeps,
  input: PreviewInvoiceInput
): Promise<PreviewInvoiceResult> {
  const invoice = buildPurchaseInvoice(input, deps.defaults)
  const { errors, warnings, liveChecksPerformed } = await validateInvoice(
    deps,
    invoice,
    input.runLiveChecks ?? true
  )
  const isValid = errors.length === 0
  return {
    isValid,
    readyToSubmit: isValid,
    errors,
    warnings,
    liveChecksPerformed,
    totals: invoice.totals,
    preview: buildValidationPreview(invoice)
  }
}

function buildDryRunResult(
  invoice: PurchaseInvoice,
  baseUrl: string,
  options: { continueToSave: boolean; warnings: ValidationIssue[] }
): CreateInvoiceResult {
  const pairs = buildPurchaseInvoiceFormPairs(invoice, {
    oper: 'add',
    continueToSave: options.continueToSave
  })
  return {
    created: false,
    dryRun: true,
    needsExpiryOverride: false,
    erpTransId: null,
    message: 'ERP_DRY_RUN=true: validated and serialized payload without posting to live ERP.',
    inventoryDocCreated: false,
    inventoryDocMessage: null,
    formFieldCount: pairs.length,
    endpoint: `${baseUrl}/APTransaction/APInvoiceMasterEditDataRefactor?id=null`,
    warnings: options.warnings,
    totals: invoice.totals
  }
}

function buildExpiryOverrideResult(
  invoice: PurchaseInvoice,
  message: string,
  warnings: ValidationIssue[]
): CreateInvoiceResult {
  return {
    created: false,
    dryRun: false,
    needsExpiryOverride: true,
    erpTransId: null,
    message,
    inventoryDocCreated: false,
    inventoryDocMessage: null,
    warnings,
    totals: invoice.totals
  }
}

async function finalizeLiveCreate(
  deps: InvoiceUseCasesDeps,
  invoice: PurchaseInvoice,
  params: {
    transId: number | null
    message: string
    input: CreateInvoiceInput
    receiptDateIso: string
    warnings: ValidationIssue[]
  }
): Promise<CreateInvoiceResult> {
  const inv = await maybeCreateInventoryReceipt(deps.erp, invoice, {
    transId: params.transId,
    input: params.input,
    receiptDateIso: params.receiptDateIso
  })
  return {
    created: true,
    dryRun: false,
    needsExpiryOverride: false,
    erpTransId: params.transId,
    message: params.message,
    inventoryDocCreated: inv.created,
    inventoryDocMessage: inv.message,
    warnings: params.warnings,
    totals: invoice.totals
  }
}

async function executeCreate(
  deps: InvoiceUseCasesDeps,
  input: CreateInvoiceInput
): Promise<CreateInvoiceResult> {
  assertCreateGuards(input)
  const invoice = buildPurchaseInvoice(input, deps.defaults)
  const { errors, warnings } = await validateInvoice(deps, invoice, input.runLiveChecks ?? true)
  assertNoValidationErrors(errors)
  const continueToSave = input.continueOnExpiryWarning ?? false
  const receiptDateIso = normalizeIsoDate(input.receiptDate) ?? invoice.invoiceDate
  if (deps.erp.dryRun) {
    return buildDryRunResult(invoice, deps.erp.baseUrl, { continueToSave, warnings })
  }
  const res = await deps.erp.submitPurchaseInvoice({ invoice, continueToSave })
  if (!res.status) {
    if (res.haveRight && !continueToSave) {
      return buildExpiryOverrideResult(invoice, res.message, warnings)
    }
    throw new McpDomainError(
      'VALIDATION',
      `ERP rejected purchase invoice: ${res.message}`,
      'Fix the reported issue, re-run ihc_preview_purchase_invoice, and retry.'
    )
  }
  return finalizeLiveCreate(deps, invoice, {
    transId: res.transId,
    message: res.message,
    input,
    receiptDateIso,
    warnings
  })
}

export function createInvoiceUseCases(deps: InvoiceUseCasesDeps): InvoiceUseCases {
  return {
    previewInvoice: (input) => executePreview(deps, input),
    createInvoice: (input) => executeCreate(deps, input),
    updateInvoice: (input) => executeUpdate(deps, input),
    deleteInvoice: (input) => executeDelete(deps, input)
  }
}
