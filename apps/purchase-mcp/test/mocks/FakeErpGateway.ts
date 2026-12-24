import type {
  CreateInventoryDocInput,
  ErpConnectionStatus,
  ErpDeleteResult,
  ErpInventoryDocResult,
  ErpItemOption,
  ErpLookupOption,
  ErpRedundancyResult,
  ErpSubmitResult,
  ErpSupplierOption,
  ErpUomOption,
  IErpGateway,
  ListRecentInvoicesQuery,
  ReferenceDataKind,
  SearchItemsQuery
} from '../../src/application'
import type { InvoicePdfDocumentType, PurchaseInvoice, ReportLanguage } from '../../src/domain'

export class FakeErpGateway implements IErpGateway {
  isConfigured = true
  baseUrl = 'http://mock-erp.local:800'
  dryRun = false
  requireExpiryOverride = false
  readonly duplicatePairs = new Set<string>(['42:DUP-001'])
  readonly postedInvoiceIds = new Set<number>([7777])
  readonly submittedInvoices: { invoice: PurchaseInvoice; continueToSave: boolean }[] = []
  readonly updatedInvoices: {
    transactionId: number
    invoice: PurchaseInvoice
    continueToSave: boolean
  }[] = []
  readonly deletedInvoiceIds: number[] = []
  readonly inventoryDocs: CreateInventoryDocInput[] = []
  readonly linkedInventoryIds = new Map<number, number>([[9001, 4401]])
  readonly downloadedReports: {
    documentType: InvoicePdfDocumentType
    recordId: number
    language: ReportLanguage
  }[] = []

  readonly suppliers: ErpSupplierOption[] = [
    { id: 42, name: 'PharmaDist DZ', code: 'SUP-042', organization: 'PharmaDist' },
    { id: 77, name: 'LabTech Medical', code: 'SUP-077', organization: 'LabTech' }
  ]

  readonly items: ErpItemOption[] = [
    {
      id: 3001,
      code: 'PH-101',
      name: 'Paracetamol 1g',
      description: 'Paracetamol 1g box',
      isExpired: true,
      expiredPeriod: 6,
      expiredPeriodCategory: 'Month',
      defaultUomId: 1,
      defaultUomName: 'Box',
      uomGroupId: 1,
      isService: false,
      unitRetailPrice: 200
    },
    {
      id: 3002,
      code: 'PH-102',
      name: 'Sterile Gauze',
      description: 'Sterile gauze pack',
      isExpired: false,
      expiredPeriod: null,
      expiredPeriodCategory: null,
      defaultUomId: 1,
      defaultUomName: 'Pack',
      uomGroupId: 1,
      isService: false,
      unitRetailPrice: 500
    }
  ]

  checkConnection(): Promise<ErpConnectionStatus> {
    return Promise.resolve({
      baseUrl: this.baseUrl,
      credentialsConfigured: this.isConfigured,
      username: this.isConfigured ? 'buyer1' : null,
      dryRun: this.dryRun,
      reachable: true,
      authenticated: this.isConfigured,
      loginPageStatus: 200,
      branches: [{ id: 1, name: 'IHC', code: 'BR01' }],
      error: null
    })
  }

  searchSuppliers(query: {
    text?: string | undefined
    contactId?: number | undefined
  }): Promise<ErpSupplierOption[]> {
    const q = (query.text ?? '').toLowerCase()
    return Promise.resolve(
      this.suppliers.filter((s) => {
        if (query.contactId !== undefined && s.id !== query.contactId) {
          return false
        }
        return (
          q.length === 0 || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
        )
      })
    )
  }

  getContactDefaults(input: {
    branchId: number
    supplierId: number
  }): Promise<Record<string, unknown> | null> {
    return Promise.resolve({
      SupplierId: input.supplierId,
      BranchId: input.branchId,
      PaymentTermId: 3,
      ApIntegrationId: 4
    })
  }

  getContactGroupIntegration(_contactId: number): Promise<Record<string, unknown> | null> {
    return Promise.resolve({ GroupId: 2, IntegrationId: 4 })
  }

  searchItems(query: SearchItemsQuery): Promise<ErpItemOption[]> {
    const q = (query.text ?? '').toLowerCase()
    return Promise.resolve(
      this.items.filter((i) => {
        if (query.itemId !== undefined && i.id !== query.itemId) {
          return false
        }
        return (
          q.length === 0 || i.code.toLowerCase().includes(q) || i.name.toLowerCase().includes(q)
        )
      })
    )
  }

  getItemUoms(_input: { itemId: number }): Promise<ErpUomOption[]> {
    return Promise.resolve([
      { id: 1, name: 'Box', equivalent: 1, unitRetailPrice: 200 },
      { id: 2, name: 'Carton', equivalent: 10, unitRetailPrice: 2000 }
    ])
  }

  getItemLastUnitPrice(input: { itemId: number; uomId: number }): Promise<number | null> {
    return Promise.resolve(input.itemId === 3001 ? 120 : 400)
  }

  getReferenceData(input: {
    kind: ReferenceDataKind
  }): Promise<ErpLookupOption[] | Record<string, unknown> | null> {
    if (input.kind === 'invoice_type_defaults') {
      return Promise.resolve({ BranchId: 1, APInvoiceTypeId: 1, DocumentSerialId: 50 })
    }
    return Promise.resolve([{ id: 144, name: 'Main Store', code: 'W144' }])
  }

  validateInvoiceRedundancy(input: {
    supplierId: number
    supplierInv: string
  }): Promise<ErpRedundancyResult> {
    const key = `${String(input.supplierId)}:${input.supplierInv}`
    if (this.duplicatePairs.has(key)) {
      return Promise.resolve({
        isUnique: false,
        message: 'This invoice already exist before from that supplier'
      })
    }
    return Promise.resolve({ isUnique: true, message: '' })
  }

  listRecentInvoices(_query: ListRecentInvoicesQuery): Promise<Record<string, unknown>> {
    return Promise.resolve({ Success: true, Results: [{ Id: 8471, SupplierInv: 'FAC-100' }] })
  }

  getInvoiceDetails(masterId: number): Promise<Record<string, unknown>[]> {
    return Promise.resolve([{ MasterId: masterId, ItemId: 3001, Quantity: 10 }])
  }

  isInvoicePosted(transactionId: number): Promise<boolean> {
    return Promise.resolve(this.postedInvoiceIds.has(transactionId))
  }

  submitPurchaseInvoice(input: {
    invoice: PurchaseInvoice
    continueToSave: boolean
  }): Promise<ErpSubmitResult> {
    if (this.requireExpiryOverride && !input.continueToSave) {
      return Promise.resolve({
        status: false,
        transId: null,
        message: 'Item expired period is less than threshold. Continue?',
        haveRight: true
      })
    }
    this.submittedInvoices.push(input)
    return Promise.resolve({
      status: true,
      transId: 9001,
      message: 'Purchase invoice saved successfully',
      haveRight: false
    })
  }

  updatePurchaseInvoice(input: {
    transactionId: number
    invoice: PurchaseInvoice
    continueToSave: boolean
  }): Promise<ErpSubmitResult> {
    this.updatedInvoices.push(input)
    return Promise.resolve({
      status: true,
      transId: input.transactionId,
      message: 'Purchase invoice updated successfully',
      haveRight: false
    })
  }

  deletePurchaseInvoice(transactionId: number): Promise<ErpDeleteResult> {
    this.deletedInvoiceIds.push(transactionId)
    return Promise.resolve({ status: true, message: 'Purchase invoice deleted successfully.' })
  }

  createInventoryDocument(input: CreateInventoryDocInput): Promise<ErpInventoryDocResult> {
    this.inventoryDocs.push(input)
    return Promise.resolve({ status: true, message: 'Inventory document created successfully' })
  }

  findLinkedInventoryTransactionId(invoiceTransactionId: number): Promise<number | null> {
    return Promise.resolve(this.linkedInventoryIds.get(invoiceTransactionId) ?? null)
  }

  downloadReportPdf(input: {
    documentType: InvoicePdfDocumentType
    recordId: number
    language: ReportLanguage
  }): Promise<Uint8Array> {
    this.downloadedReports.push(input)
    return Promise.resolve(new TextEncoder().encode('%PDF-1.4\n%fake-ihc-report\n%%EOF'))
  }
}
