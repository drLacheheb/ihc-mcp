import type { InvoicePdfDocumentType, PurchaseInvoice, ReportLanguage } from '../../domain'

export type ReferenceDataKind =
  | 'branches'
  | 'warehouses'
  | 'all_warehouses'
  | 'recipients'
  | 'departments'
  | 'currencies'
  | 'payment_terms'
  | 'integrations'
  | 'purchase_agents'
  | 'box_files'
  | 'invoice_type_defaults'

export interface ErpLookupOption {
  readonly id: number
  readonly name: string
  readonly code?: string | undefined
  readonly extra?: Record<string, unknown> | undefined
}

export interface ErpSupplierOption {
  readonly id: number
  readonly name: string
  readonly code: string
  readonly organization: string
}

export interface ErpItemOption {
  readonly id: number
  readonly code: string
  readonly name: string
  readonly description: string
  readonly isExpired: boolean
  readonly expiredPeriod: number | null
  readonly expiredPeriodCategory: string | null
  readonly defaultUomId: number | null
  readonly defaultUomName: string
  readonly uomGroupId: number | null
  readonly isService: boolean
  readonly unitRetailPrice: number | null
}

export interface ErpUomOption {
  readonly id: number
  readonly name: string
  readonly equivalent: number | null
  readonly unitRetailPrice: number | null
}

export interface ErpConnectionStatus {
  readonly baseUrl: string
  readonly credentialsConfigured: boolean
  readonly username: string | null
  readonly dryRun: boolean
  readonly reachable: boolean
  readonly authenticated: boolean
  readonly loginPageStatus: number | null
  readonly branches: readonly ErpLookupOption[]
  readonly error: string | null
}

export interface ErpRedundancyResult {
  readonly isUnique: boolean
  readonly message: string
}

export interface ErpSubmitResult {
  readonly status: boolean
  readonly transId: number | null
  readonly message: string
  readonly haveRight: boolean
}

export interface ErpInventoryDocResult {
  readonly status: boolean
  readonly message: string
}

export interface ErpDeleteResult {
  readonly status: boolean
  readonly message: string
}

export interface SearchItemsQuery {
  readonly text?: string | undefined
  readonly itemId?: number | undefined
  readonly warehouseId?: number | undefined
  readonly onlyServiceItems?: boolean | undefined
  readonly onlyInventoryItems?: boolean | undefined
}

export interface ListRecentInvoicesQuery {
  readonly supplierId?: number | undefined
  readonly supplierInv?: string | undefined
  readonly boxFile?: number | undefined
  readonly transactionId?: number | undefined
  readonly notes?: string | undefined
}

export interface CreateInventoryDocInput {
  readonly transId: number
  readonly branchId: number
  readonly fileNum: number
  readonly receiptDateIso: string
  readonly docNum?: number | undefined
}

export interface IErpGateway {
  readonly isConfigured: boolean
  readonly baseUrl: string
  readonly dryRun: boolean
  checkConnection(): Promise<ErpConnectionStatus>
  searchSuppliers(query: {
    text?: string | undefined
    contactId?: number | undefined
  }): Promise<ErpSupplierOption[]>
  getContactDefaults(input: {
    branchId: number
    supplierId: number
  }): Promise<Record<string, unknown> | null>
  getContactGroupIntegration(contactId: number): Promise<Record<string, unknown> | null>
  searchItems(query: SearchItemsQuery): Promise<ErpItemOption[]>
  getItemUoms(input: {
    itemId: number
    text?: string | undefined
    uomGroupId?: number | null | undefined
  }): Promise<ErpUomOption[]>
  getItemLastUnitPrice(input: { itemId: number; uomId: number }): Promise<number | null>
  getReferenceData(input: {
    kind: ReferenceDataKind
    query?: string | undefined
    branchId: number
    departmentId?: number | undefined
    invoiceTypeId?: number | undefined
  }): Promise<ErpLookupOption[] | Record<string, unknown> | null>
  validateInvoiceRedundancy(input: {
    supplierId: number
    supplierInv: string
  }): Promise<ErpRedundancyResult>
  listRecentInvoices(query: ListRecentInvoicesQuery): Promise<Record<string, unknown>>
  getInvoiceDetails(masterId: number): Promise<Record<string, unknown>[]>
  isInvoicePosted(transactionId: number): Promise<boolean>
  submitPurchaseInvoice(input: {
    invoice: PurchaseInvoice
    continueToSave: boolean
  }): Promise<ErpSubmitResult>
  updatePurchaseInvoice(input: {
    transactionId: number
    invoice: PurchaseInvoice
    continueToSave: boolean
  }): Promise<ErpSubmitResult>
  deletePurchaseInvoice(transactionId: number): Promise<ErpDeleteResult>
  createInventoryDocument(input: CreateInventoryDocInput): Promise<ErpInventoryDocResult>
  findLinkedInventoryTransactionId(invoiceTransactionId: number): Promise<number | null>
  downloadReportPdf(input: {
    documentType: InvoicePdfDocumentType
    recordId: number
    language: ReportLanguage
  }): Promise<Uint8Array>
}
