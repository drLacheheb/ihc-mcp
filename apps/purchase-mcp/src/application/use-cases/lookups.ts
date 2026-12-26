import type { ClinicDefaults } from '../../domain'
import { McpDomainError } from '../../domain'
import type {
  ErpConnectionStatus,
  ErpItemOption,
  ErpLookupOption,
  ErpSupplierOption,
  ErpUomOption,
  IErpGateway,
  ReferenceDataKind
} from '../ports'

export interface LookupSuppliersInput {
  readonly query?: string | undefined
  readonly supplierId?: number | undefined
  readonly includeDefaults?: boolean | undefined
  readonly branchId?: number | undefined
}

export interface LookupSuppliersResult {
  readonly count: number
  readonly suppliers: ErpSupplierOption[]
  readonly contactDefaults?: Record<string, unknown> | null | undefined
  readonly groupIntegration?: Record<string, unknown> | null | undefined
}

export interface LookupItemsInput {
  readonly query?: string | undefined
  readonly itemId?: number | undefined
  readonly warehouseId?: number | undefined
  readonly onlyServiceItems?: boolean | undefined
  readonly onlyInventoryItems?: boolean | undefined
  readonly includeUomsAndPrice?: boolean | undefined
  readonly uomId?: number | undefined
}

export interface LookupItemsResult {
  readonly count: number
  readonly items: ErpItemOption[]
  readonly uoms?: ErpUomOption[] | undefined
  readonly checkedUomId?: number | null | undefined
  readonly lastUnitPrice?: number | null | undefined
}

export interface LookupReferenceDataInput {
  readonly kind: ReferenceDataKind
  readonly query?: string | undefined
  readonly branchId?: number | undefined
  readonly departmentId?: number | undefined
  readonly invoiceTypeId?: number | undefined
}

export interface LookupReferenceDataResult {
  readonly kind: ReferenceDataKind
  readonly count: number
  readonly items?: ErpLookupOption[] | undefined
  readonly defaults?: Record<string, unknown> | null | undefined
}

export interface InspectInvoicesInput {
  readonly mode: 'list' | 'detail' | 'duplicate_check'
  readonly supplierId?: number | undefined
  readonly supplierInv?: string | undefined
  readonly boxFile?: number | undefined
  readonly transactionId?: number | undefined
  readonly notes?: string | undefined
}

export interface InspectInvoicesResult {
  readonly mode: 'list' | 'detail' | 'duplicate_check'
  readonly masters?: Record<string, unknown> | undefined
  readonly details?: Record<string, unknown>[] | undefined
  readonly isUnique?: boolean | undefined
  readonly message?: string | undefined
}

export interface LookupUseCases {
  checkConnection: () => Promise<ErpConnectionStatus & { readonly defaults: ClinicDefaults }>
  getSafeConfig: () => {
    readonly baseUrl: string
    readonly credentialsConfigured: boolean
    readonly dryRun: boolean
    readonly defaults: ClinicDefaults
  }
  lookupSuppliers: (input: LookupSuppliersInput) => Promise<LookupSuppliersResult>
  lookupItems: (input: LookupItemsInput) => Promise<LookupItemsResult>
  lookupReferenceData: (input: LookupReferenceDataInput) => Promise<LookupReferenceDataResult>
  inspectInvoices: (input: InspectInvoicesInput) => Promise<InspectInvoicesResult>
}

export interface LookupUseCasesDeps {
  readonly erp: IErpGateway
  readonly defaults: ClinicDefaults
}

async function resolveItemPricing(
  erp: IErpGateway,
  item: ErpItemOption,
  requestedUomId: number | undefined
): Promise<{ uoms: ErpUomOption[]; checkedUomId: number | null; lastUnitPrice: number | null }> {
  const uoms = await erp.getItemUoms({ itemId: item.id, uomGroupId: item.uomGroupId })
  const targetUomId = requestedUomId ?? item.defaultUomId ?? uoms[0]?.id ?? null
  const lastUnitPrice =
    targetUomId !== null
      ? await erp.getItemLastUnitPrice({ itemId: item.id, uomId: targetUomId })
      : null
  return { uoms, checkedUomId: targetUomId, lastUnitPrice }
}

function selectSingleItem(
  items: readonly ErpItemOption[],
  itemId: number | undefined
): ErpItemOption | undefined {
  if (itemId !== undefined) {
    return items.find((i) => i.id === itemId) ?? items[0]
  }
  return items.length === 1 ? items[0] : undefined
}

async function runLookupSuppliers(
  deps: LookupUseCasesDeps,
  input: LookupSuppliersInput
): Promise<LookupSuppliersResult> {
  const suppliers = await deps.erp.searchSuppliers({
    text: input.query,
    contactId: input.supplierId
  })
  if (!input.includeDefaults || suppliers.length === 0) {
    return { count: suppliers.length, suppliers }
  }
  const targetId = input.supplierId ?? suppliers[0]?.id ?? 0
  const branchId = input.branchId ?? deps.defaults.branchId
  const [contactDefaults, groupIntegration] = await Promise.all([
    deps.erp.getContactDefaults({ branchId, supplierId: targetId }),
    deps.erp.getContactGroupIntegration(targetId)
  ])
  return { count: suppliers.length, suppliers, contactDefaults, groupIntegration }
}

async function runLookupItems(
  erp: IErpGateway,
  input: LookupItemsInput
): Promise<LookupItemsResult> {
  const items = await erp.searchItems({
    text: input.query,
    itemId: input.itemId,
    warehouseId: input.warehouseId,
    onlyServiceItems: input.onlyServiceItems,
    onlyInventoryItems: input.onlyInventoryItems
  })
  const target = selectSingleItem(items, input.itemId)
  if (!input.includeUomsAndPrice || !target) {
    return { count: items.length, items }
  }
  const [pricing, detailed] = await Promise.all([
    resolveItemPricing(erp, target, input.uomId),
    input.itemId === undefined && input.warehouseId === undefined
      ? erp.searchItems({ itemId: target.id })
      : Promise.resolve([])
  ])
  const hydrated = detailed[0]
  const finalItems = hydrated ? items.map((i) => (i.id === hydrated.id ? hydrated : i)) : items
  return { count: finalItems.length, items: finalItems, ...pricing }
}

async function runLookupReference(
  deps: LookupUseCasesDeps,
  input: LookupReferenceDataInput
): Promise<LookupReferenceDataResult> {
  const data = await deps.erp.getReferenceData({
    kind: input.kind,
    query: input.query,
    branchId: input.branchId ?? deps.defaults.branchId,
    departmentId: input.departmentId ?? 0,
    invoiceTypeId: input.invoiceTypeId ?? deps.defaults.invoiceTypeId
  })
  if (input.kind === 'invoice_type_defaults') {
    const record = Array.isArray(data) ? null : data
    return { kind: input.kind, count: record ? 1 : 0, defaults: record }
  }
  const items = Array.isArray(data) ? data : []
  return { kind: input.kind, count: items.length, items }
}

async function runInspectInvoices(
  erp: IErpGateway,
  input: InspectInvoicesInput
): Promise<InspectInvoicesResult> {
  if (input.mode === 'duplicate_check') {
    if (!input.supplierId || !input.supplierInv?.trim()) {
      throw new McpDomainError(
        'VALIDATION',
        'duplicate_check mode requires both supplierId and supplierInv.'
      )
    }
    const res = await erp.validateInvoiceRedundancy({
      supplierId: input.supplierId,
      supplierInv: input.supplierInv.trim()
    })
    return { mode: 'duplicate_check', isUnique: res.isUnique, message: res.message }
  }
  if (input.mode === 'detail') {
    if (!input.transactionId) {
      throw new McpDomainError('VALIDATION', 'detail mode requires transactionId.')
    }
    return { mode: 'detail', details: await erp.getInvoiceDetails(input.transactionId) }
  }
  const masters = await erp.listRecentInvoices({
    supplierId: input.supplierId,
    supplierInv: input.supplierInv,
    boxFile: input.boxFile,
    transactionId: input.transactionId,
    notes: input.notes
  })
  return { mode: 'list', masters }
}

export function createLookupUseCases(deps: LookupUseCasesDeps): LookupUseCases {
  return {
    async checkConnection() {
      const status = await deps.erp.checkConnection()
      return { ...status, defaults: deps.defaults }
    },
    getSafeConfig() {
      return {
        baseUrl: deps.erp.baseUrl,
        credentialsConfigured: deps.erp.isConfigured,
        dryRun: deps.erp.dryRun,
        defaults: deps.defaults
      }
    },
    lookupSuppliers: (input) => runLookupSuppliers(deps, input),
    lookupItems: (input) => runLookupItems(deps.erp, input),
    lookupReferenceData: (input) => runLookupReference(deps, input),
    inspectInvoices: (input) => runInspectInvoices(deps.erp, input)
  }
}
