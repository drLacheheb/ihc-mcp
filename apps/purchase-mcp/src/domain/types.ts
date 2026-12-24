export type InvoiceLineStatus = 'newRow' | 'edited' | 'deleted' | ''

export interface ClinicDefaults {
  readonly branchId: number
  readonly invoiceTypeId: number
  readonly currencyId: number
  readonly currencyRate: number
  readonly mainCurrencyRate: number
  readonly paymentTermId: number
  readonly integrationId: number
  readonly purchaseAgentId: number
  readonly departmentId: number
  readonly recipientId: number
  readonly warehouseId: number
  readonly boxFile: number
  readonly salesTaxAfterDiscount: boolean
  readonly withholdTaxAfterDiscount: boolean
  readonly cumulativeDiscount: boolean
}

export const DEFAULT_CLINIC_IDS: ClinicDefaults = {
  branchId: 1,
  invoiceTypeId: 1,
  currencyId: 3,
  currencyRate: 1,
  mainCurrencyRate: 0.14286,
  paymentTermId: 3,
  integrationId: 4,
  purchaseAgentId: 116,
  departmentId: 2,
  recipientId: 15,
  warehouseId: 144,
  boxFile: 30,
  salesTaxAfterDiscount: true,
  withholdTaxAfterDiscount: true,
  cumulativeDiscount: false
}

export interface InvoiceLineInput {
  readonly detailId?: number | undefined
  readonly status?: InvoiceLineStatus | undefined
  readonly itemId?: number | null | undefined
  readonly itemCode?: string | undefined
  readonly itemName?: string | undefined
  readonly isExpired?: boolean | undefined
  readonly expiredPeriod?: number | null | undefined
  readonly expiredPeriodCategory?: string | null | undefined
  readonly uomId?: number | null | undefined
  readonly uomName?: string | undefined
  readonly warehouseId?: number | null | undefined
  readonly warehouseName?: string | undefined
  readonly recipientId?: number | null | undefined
  readonly recipientName?: string | undefined
  readonly quantity?: number | undefined
  readonly unitPrice?: number | undefined
  readonly lastUnitPrice?: number | null | undefined
  readonly unitRetailPrice?: number | null | undefined
  readonly cashDiscountPercent?: number | undefined
  readonly seasonalDiscountPercent?: number | undefined
  readonly quantityDiscountPercent?: number | undefined
  readonly specialDiscountPercent?: number | undefined
  readonly salesTaxPercent?: number | undefined
  readonly addRatioTaxPercent?: number | undefined
  readonly withholdTaxPercent?: number | undefined
  readonly batch?: string | undefined
  readonly lott?: string | undefined
  readonly expiryDate?: string | null | undefined
  readonly bonusQuantity?: number | null | undefined
  readonly quantityBeforeBonus?: number | null | undefined
  readonly quantityBonusPercent?: number | null | undefined
  readonly poDetailId?: number | null | undefined
  readonly notes?: string | undefined
}

export interface PurchaseInvoiceInput {
  readonly transactionId?: number | undefined
  readonly supplierId?: number | null | undefined
  readonly supplierName?: string | undefined
  readonly supplierInv?: string | undefined
  readonly invoiceDate?: string | undefined
  readonly invoiceDueDate?: string | null | undefined
  readonly invoiceNumber?: number | undefined
  readonly poNumberManual?: string | undefined
  readonly specialNumber?: string | undefined
  readonly boxNumber?: string | undefined
  readonly boxFile?: number | undefined
  readonly branchId?: number | undefined
  readonly invoiceTypeId?: number | undefined
  readonly purchaseAgentId?: number | undefined
  readonly paymentTermId?: number | null | undefined
  readonly integrationId?: number | null | undefined
  readonly departmentId?: number | null | undefined
  readonly warehouseId?: number | null | undefined
  readonly warehouseName?: string | undefined
  readonly recipientId?: number | null | undefined
  readonly recipientName?: string | undefined
  readonly currencyId?: number | undefined
  readonly currencyRate?: number | undefined
  readonly mainCurrencyRate?: number | undefined
  readonly pricelistId?: number | null | undefined
  readonly contractId?: number | null | undefined
  readonly assignToId?: number | null | undefined
  readonly glJournalId?: number | null | undefined
  readonly cumulativeDiscount?: boolean | undefined
  readonly salesTaxAfterDiscount?: boolean | undefined
  readonly withholdTaxAfterDiscount?: boolean | undefined
  readonly headerCashDiscountPercent?: number | undefined
  readonly headerSeasonalDiscountPercent?: number | undefined
  readonly headerQuantityDiscountPercent?: number | undefined
  readonly headerSpecialDiscountPercent?: number | undefined
  readonly headerSalesTaxPercent?: number | undefined
  readonly headerAddRatioTaxPercent?: number | undefined
  readonly headerWithholdTaxPercent?: number | undefined
  readonly masterNotes?: string | undefined
  readonly lines: readonly InvoiceLineInput[]
}

export interface ComputedLineAmounts {
  readonly billableQuantity: number
  readonly totalPrice: number
  readonly cashDiscount: number
  readonly seasonalDiscount: number
  readonly quantityDiscount: number
  readonly specialDiscount: number
  readonly salesTax: number
  readonly addRatioTax: number
  readonly withholdTax: number
  readonly net: number
  readonly totalPriceEquivalent: number
  readonly netEquivalent: number
}

export interface PurchaseInvoiceLine {
  readonly lineNumber: number
  readonly detailId: number
  readonly status: InvoiceLineStatus
  readonly itemId: number | null
  readonly itemCode: string
  readonly itemName: string
  readonly isExpired: boolean
  readonly expiredPeriod: number | null
  readonly expiredPeriodCategory: string | null
  readonly uomId: number | null
  readonly uomName: string
  readonly warehouseId: number | null
  readonly warehouseName: string
  readonly recipientId: number | null
  readonly recipientName: string
  readonly quantity: number
  readonly unitPrice: number
  readonly lastUnitPrice: number | null
  readonly unitRetailPrice: number | null
  readonly cashDiscountPercent: number
  readonly seasonalDiscountPercent: number
  readonly quantityDiscountPercent: number
  readonly specialDiscountPercent: number
  readonly salesTaxPercent: number
  readonly addRatioTaxPercent: number
  readonly withholdTaxPercent: number
  readonly batch: string
  readonly lott: string
  readonly expiryDate: string | null
  readonly bonusQuantity: number | null
  readonly quantityBeforeBonus: number | null
  readonly quantityBonusPercent: number | null
  readonly poDetailId: number | null
  readonly notes: string
  readonly computed: ComputedLineAmounts
}

export interface InvoiceTotals {
  readonly lineCount: number
  readonly totalInvoice: number
  readonly totalCashDiscount: number
  readonly totalSeasonalDiscount: number
  readonly totalQuantityDiscount: number
  readonly totalSpecialDiscount: number
  readonly totalDiscounts: number
  readonly totalSalesTax: number
  readonly totalAddRatioTax: number
  readonly totalWithholdTax: number
  readonly invoiceNet: number
  readonly invoiceTotalEquivalent: number
  readonly invoiceNetEquivalent: number
}

export interface PurchaseInvoice {
  readonly transactionId: number | null
  readonly branchId: number
  readonly invoiceTypeId: number
  readonly supplierId: number | null
  readonly supplierName: string
  readonly purchaseAgentId: number
  readonly invoiceDate: string
  readonly invoiceDueDate: string | null
  readonly invoiceNumber: number
  readonly boxFile: number
  readonly supplierInv: string
  readonly specialNumber: string
  readonly boxNumber: string
  readonly poNumberManual: string
  readonly paymentTermId: number | null
  readonly integrationId: number | null
  readonly departmentId: number | null
  readonly warehouseId: number | null
  readonly warehouseName: string
  readonly recipientId: number | null
  readonly recipientName: string
  readonly currencyId: number
  readonly currencyRate: number
  readonly mainCurrencyRate: number
  readonly pricelistId: number | null
  readonly contractId: number | null
  readonly assignToId: number | null
  readonly glJournalId: number | null
  readonly cumulativeDiscount: boolean
  readonly salesTaxAfterDiscount: boolean
  readonly withholdTaxAfterDiscount: boolean
  readonly headerCashDiscountPercent: number
  readonly headerSeasonalDiscountPercent: number
  readonly headerQuantityDiscountPercent: number
  readonly headerSpecialDiscountPercent: number
  readonly headerSalesTaxPercent: number
  readonly headerAddRatioTaxPercent: number
  readonly headerWithholdTaxPercent: number
  readonly masterNotes: string
  readonly lines: readonly PurchaseInvoiceLine[]
  readonly totals: InvoiceTotals
}

export interface ValidationIssue {
  readonly severity: 'error' | 'warning'
  readonly code: string
  readonly field: string
  readonly message: string
  readonly lineNumber: number | null
}
