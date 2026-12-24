import { asArray, asObjectOrNull, ErpHttpSession, type HttpSessionConfig } from '@ihc/erp-core/http'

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
} from '../application'
import {
  buildPurchaseInvoiceFormBody,
  type InvoicePdfDocumentType,
  isoToDmy,
  type PurchaseInvoice,
  type ReportLanguage
} from '../domain'
import { probeErpConnection } from './erp-connection'
import { downloadErpReportPdf, lookupLinkedInventoryReceiptId } from './erp-reports'
import {
  buildReferenceEndpoint,
  mapDeleteResponse,
  mapInventoryDocResponse,
  mapItemOption,
  mapLookupOption,
  mapRedundancyResponse,
  mapSubmitResponse,
  mapSupplierOption,
  mapUomOption
} from './purchase-mappers'

export interface HttpErpGatewayConfig extends HttpSessionConfig {
  readonly dryRun?: boolean | undefined
}

export class HttpErpGateway implements IErpGateway {
  readonly baseUrl: string
  readonly dryRun: boolean
  private readonly session: ErpHttpSession

  constructor(config: HttpErpGatewayConfig) {
    this.session = new ErpHttpSession({
      ...config,
      userAgent: config.userAgent ?? 'ihc-purchase-mcp/0.1.0'
    })
    this.baseUrl = this.session.baseUrl
    this.dryRun = config.dryRun ?? false
  }

  get isConfigured(): boolean {
    return this.session.isConfigured
  }

  checkConnection(): Promise<ErpConnectionStatus> {
    return probeErpConnection(this.session, this.dryRun)
  }

  async searchSuppliers(query: {
    text?: string | undefined
    contactId?: number | undefined
  }): Promise<ErpSupplierOption[]> {
    const raw = await this.session.requestJson({
      method: 'GET',
      path: '/Lookup2/ContactsSupplier',
      params: { text: query.text ?? '', cId: query.contactId },
      context: 'Lookup2/ContactsSupplier'
    })
    return asArray(raw).map(mapSupplierOption)
  }

  async getContactDefaults(input: {
    branchId: number
    supplierId: number
  }): Promise<Record<string, unknown> | null> {
    return asObjectOrNull(
      await this.session.requestJson({
        method: 'GET',
        path: '/ContactDefault/GetContactDefaults',
        params: { branchId: input.branchId, supplierId: input.supplierId },
        context: 'ContactDefault/GetContactDefaults'
      })
    )
  }

  async getContactGroupIntegration(contactId: number): Promise<Record<string, unknown> | null> {
    return asObjectOrNull(
      await this.session.requestJson({
        method: 'GET',
        path: '/ApGroupIntegration/GetContactGroupApIntegration',
        params: { contactId },
        context: 'ApGroupIntegration/GetContactGroupApIntegration'
      })
    )
  }

  async searchItems(query: SearchItemsQuery): Promise<ErpItemOption[]> {
    const isWh = query.warehouseId !== undefined
    const raw = await this.session.requestJson({
      method: 'GET',
      path: isWh ? '/Item/WarehouseItemApLookup' : '/Item/ApItemLookup',
      params: isWh
        ? { text: query.text ?? '', warehouseId: query.warehouseId, cId: query.itemId }
        : {
            text: query.text ?? '',
            cId: query.itemId,
            isServiceItem: query.onlyServiceItems ? 'true' : undefined,
            isInventoryItem: query.onlyInventoryItems ? 'true' : undefined
          },
      context: isWh ? 'Item/WarehouseItemApLookup' : 'Item/ApItemLookup'
    })
    return asArray(raw).map(mapItemOption)
  }

  async getItemUoms(input: {
    itemId: number
    text?: string | undefined
    uomGroupId?: number | null | undefined
  }): Promise<ErpUomOption[]> {
    const raw = await this.session.requestJson({
      method: 'GET',
      path: '/UOM/LookupUom',
      params: {
        text: input.text ?? '',
        itemId: input.itemId,
        uomGrp: input.uomGroupId ?? undefined
      },
      context: 'UOM/LookupUom'
    })
    return asArray(raw).map(mapUomOption)
  }

  async getItemLastUnitPrice(input: { itemId: number; uomId: number }): Promise<number | null> {
    const raw = await this.session.requestJson({
      method: 'GET',
      path: '/ApInvoices/GetItemLastUnitPrice',
      params: { Id: input.itemId, UomId: input.uomId },
      context: 'ApInvoices/GetItemLastUnitPrice'
    })
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : null
  }

  async getReferenceData(input: {
    kind: ReferenceDataKind
    query?: string | undefined
    branchId: number
    departmentId?: number | undefined
    invoiceTypeId?: number | undefined
  }): Promise<ErpLookupOption[] | Record<string, unknown> | null> {
    const spec = buildReferenceEndpoint(input)
    const raw = await this.session.requestJson({
      method: 'GET',
      path: spec.path,
      params: spec.params,
      context: spec.path
    })
    return input.kind === 'invoice_type_defaults'
      ? asObjectOrNull(raw)
      : asArray(raw).map(mapLookupOption)
  }

  async validateInvoiceRedundancy(input: {
    supplierId: number
    supplierInv: string
  }): Promise<ErpRedundancyResult> {
    const formBody = new URLSearchParams({
      invoiceNumber: input.supplierInv,
      SupplierId: String(input.supplierId)
    }).toString()
    const raw = await this.session.requestJson({
      method: 'POST',
      path: '/APTransaction/ValidateInvoiceRedundancy',
      formBody,
      context: 'APTransaction/ValidateInvoiceRedundancy'
    })
    return mapRedundancyResponse(raw)
  }

  async listRecentInvoices(query: ListRecentInvoicesQuery): Promise<Record<string, unknown>> {
    return (
      asObjectOrNull(
        await this.session.requestJson({
          method: 'GET',
          path: '/TbApInvoice/MastersQuery',
          params: {
            SupplierFilter: query.supplierId,
            SupplierInvFilter: query.supplierInv,
            BoxFileFilter: query.boxFile,
            transactionId: query.transactionId,
            NotesFilter: query.notes
          },
          context: 'TbApInvoice/MastersQuery'
        })
      ) ?? { Success: false }
    )
  }

  async getInvoiceDetails(masterId: number): Promise<Record<string, unknown>[]> {
    const raw = await this.session.requestJson({
      method: 'GET',
      path: '/TbApInvoice/DetailsQuery',
      params: { masterId },
      context: 'TbApInvoice/DetailsQuery'
    })
    return asArray(raw).map((item) => asObjectOrNull(item) ?? {})
  }

  async isInvoicePosted(transactionId: number): Promise<boolean> {
    const raw = await this.session.requestJson({
      method: 'GET',
      path: '/APTransaction/IsPostedApInvoice',
      params: { invoiceId: transactionId },
      context: 'APTransaction/IsPostedApInvoice'
    })
    return raw === true
  }

  async submitPurchaseInvoice(input: {
    invoice: PurchaseInvoice
    continueToSave: boolean
  }): Promise<ErpSubmitResult> {
    const formBody = buildPurchaseInvoiceFormBody(input.invoice, {
      oper: 'add',
      continueToSave: input.continueToSave
    })
    const raw = await this.session.requestJson({
      method: 'POST',
      path: '/APTransaction/APInvoiceMasterEditDataRefactor',
      params: { id: 'null' },
      formBody,
      context: 'APTransaction/APInvoiceMasterEditDataRefactor'
    })
    return mapSubmitResponse(raw)
  }

  async updatePurchaseInvoice(input: {
    transactionId: number
    invoice: PurchaseInvoice
    continueToSave: boolean
  }): Promise<ErpSubmitResult> {
    const formBody = buildPurchaseInvoiceFormBody(
      { ...input.invoice, transactionId: input.transactionId },
      { oper: 'edit', continueToSave: input.continueToSave }
    )
    const raw = await this.session.requestJson({
      method: 'POST',
      path: '/APTransaction/APInvoiceMasterEditDataRefactor',
      params: { id: input.transactionId },
      formBody,
      context: 'APTransaction/APInvoiceMasterEditDataRefactor(edit)'
    })
    return mapSubmitResponse(raw)
  }

  async deletePurchaseInvoice(transactionId: number): Promise<ErpDeleteResult> {
    const formBody = new URLSearchParams({
      id: String(transactionId),
      oper: 'del'
    }).toString()
    const raw = await this.session.requestJson({
      method: 'POST',
      path: '/APTransaction/APInvoiceMasterEditDataRefactor',
      formBody,
      context: 'APTransaction/APInvoiceMasterEditDataRefactor(del)'
    })
    return mapDeleteResponse(raw)
  }

  async createInventoryDocument(input: CreateInventoryDocInput): Promise<ErpInventoryDocResult> {
    const form = new URLSearchParams({
      reqId: String(input.transId),
      fileNum: String(input.fileNum),
      branchId: String(input.branchId),
      receiptDate: isoToDmy(input.receiptDateIso),
      IsCopyAttatshments: 'false'
    })
    if (input.docNum !== undefined) {
      form.set('docNum', String(input.docNum))
    }
    const raw = await this.session.requestJson({
      method: 'POST',
      path: '/APTransaction/CreateInventoryDocument',
      formBody: form.toString(),
      context: 'APTransaction/CreateInventoryDocument'
    })
    return mapInventoryDocResponse(raw)
  }

  findLinkedInventoryTransactionId(invoiceTransactionId: number): Promise<number | null> {
    return lookupLinkedInventoryReceiptId(this.session, invoiceTransactionId)
  }

  downloadReportPdf(input: {
    documentType: InvoicePdfDocumentType
    recordId: number
    language: ReportLanguage
  }): Promise<Uint8Array> {
    return downloadErpReportPdf(this.session, input)
  }
}
