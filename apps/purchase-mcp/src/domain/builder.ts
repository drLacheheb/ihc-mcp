import { normalizeIsoDate, todayIsoDate } from '@ihc/erp-core'

import { calculateLineAmounts, type CalculationPolicy, recalculateInvoice } from './calculator'
import type {
  ClinicDefaults,
  InvoiceLineInput,
  InvoiceLineStatus,
  PurchaseInvoice,
  PurchaseInvoiceInput,
  PurchaseInvoiceLine
} from './types'

const ZERO_TOTALS = {
  lineCount: 0,
  totalInvoice: 0,
  totalCashDiscount: 0,
  totalSeasonalDiscount: 0,
  totalQuantityDiscount: 0,
  totalSpecialDiscount: 0,
  totalDiscounts: 0,
  totalSalesTax: 0,
  totalAddRatioTax: 0,
  totalWithholdTax: 0,
  invoiceNet: 0,
  invoiceTotalEquivalent: 0,
  invoiceNetEquivalent: 0
} as const

function trimStr(value: string | undefined): string {
  return value ? value.trim() : ''
}

function nullableId(
  value: number | null | undefined,
  fallback: number | null = null
): number | null {
  return value === undefined ? fallback : value
}

function numOrZero(value: number | undefined): number {
  return value ?? 0
}

function resolveLineStatus(input: InvoiceLineInput, detailId: number): InvoiceLineStatus {
  if (input.status !== undefined) {
    return input.status
  }
  return detailId > 0 ? 'edited' : 'newRow'
}

function buildLineIdentity(input: InvoiceLineInput, lineNumber: number) {
  const detailId = numOrZero(input.detailId)
  return {
    lineNumber,
    detailId,
    status: resolveLineStatus(input, detailId),
    itemId: nullableId(input.itemId),
    itemCode: trimStr(input.itemCode),
    itemName: trimStr(input.itemName),
    isExpired: Boolean(input.isExpired),
    expiredPeriod: nullableId(input.expiredPeriod),
    expiredPeriodCategory: input.expiredPeriodCategory ?? null,
    uomId: nullableId(input.uomId),
    uomName: trimStr(input.uomName),
    warehouseId: nullableId(input.warehouseId),
    warehouseName: trimStr(input.warehouseName),
    recipientId: nullableId(input.recipientId),
    recipientName: trimStr(input.recipientName)
  }
}

function buildLinePricing(input: InvoiceLineInput) {
  return {
    quantity: numOrZero(input.quantity),
    unitPrice: numOrZero(input.unitPrice),
    lastUnitPrice: nullableId(input.lastUnitPrice),
    unitRetailPrice: nullableId(input.unitRetailPrice),
    cashDiscountPercent: numOrZero(input.cashDiscountPercent),
    seasonalDiscountPercent: numOrZero(input.seasonalDiscountPercent),
    quantityDiscountPercent: numOrZero(input.quantityDiscountPercent),
    specialDiscountPercent: numOrZero(input.specialDiscountPercent),
    salesTaxPercent: numOrZero(input.salesTaxPercent),
    addRatioTaxPercent: numOrZero(input.addRatioTaxPercent),
    withholdTaxPercent: numOrZero(input.withholdTaxPercent)
  }
}

function buildLineTracking(input: InvoiceLineInput) {
  return {
    batch: trimStr(input.batch),
    lott: trimStr(input.lott),
    expiryDate: normalizeIsoDate(input.expiryDate),
    bonusQuantity: nullableId(input.bonusQuantity),
    quantityBeforeBonus: nullableId(input.quantityBeforeBonus),
    quantityBonusPercent: nullableId(input.quantityBonusPercent),
    poDetailId: nullableId(input.poDetailId),
    notes: trimStr(input.notes)
  }
}

function buildLine(
  input: InvoiceLineInput,
  lineNumber: number,
  policy: CalculationPolicy
): PurchaseInvoiceLine {
  return {
    ...buildLineIdentity(input, lineNumber),
    ...buildLinePricing(input),
    ...buildLineTracking(input),
    computed: calculateLineAmounts(input, policy)
  }
}

function buildHeaderIdentity(
  input: PurchaseInvoiceInput,
  d: ClinicDefaults,
  referenceDate: Date | undefined
) {
  return {
    transactionId: nullableId(input.transactionId),
    branchId: input.branchId ?? d.branchId,
    invoiceTypeId: input.invoiceTypeId ?? d.invoiceTypeId,
    supplierId: nullableId(input.supplierId),
    supplierName: trimStr(input.supplierName),
    purchaseAgentId: input.purchaseAgentId ?? d.purchaseAgentId,
    invoiceDate: normalizeIsoDate(input.invoiceDate) ?? todayIsoDate(referenceDate),
    invoiceDueDate: normalizeIsoDate(input.invoiceDueDate),
    invoiceNumber: numOrZero(input.invoiceNumber),
    boxFile: input.boxFile ?? d.boxFile
  }
}

function buildHeaderDocumentsAndOrg(input: PurchaseInvoiceInput, d: ClinicDefaults) {
  return {
    supplierInv: trimStr(input.supplierInv),
    specialNumber: trimStr(input.specialNumber),
    boxNumber: trimStr(input.boxNumber),
    poNumberManual: trimStr(input.poNumberManual),
    paymentTermId: nullableId(input.paymentTermId, d.paymentTermId),
    integrationId: nullableId(input.integrationId, d.integrationId),
    departmentId: nullableId(input.departmentId, d.departmentId),
    warehouseId: nullableId(input.warehouseId, d.warehouseId),
    warehouseName: trimStr(input.warehouseName),
    recipientId: nullableId(input.recipientId, d.recipientId),
    recipientName: trimStr(input.recipientName)
  }
}

function buildHeaderCurrencyAndPolicy(input: PurchaseInvoiceInput, d: ClinicDefaults) {
  return {
    currencyId: input.currencyId ?? d.currencyId,
    currencyRate: input.currencyRate ?? d.currencyRate,
    mainCurrencyRate: input.mainCurrencyRate ?? d.mainCurrencyRate,
    pricelistId: nullableId(input.pricelistId),
    contractId: nullableId(input.contractId),
    assignToId: nullableId(input.assignToId),
    glJournalId: nullableId(input.glJournalId),
    cumulativeDiscount: input.cumulativeDiscount ?? d.cumulativeDiscount,
    salesTaxAfterDiscount: input.salesTaxAfterDiscount ?? d.salesTaxAfterDiscount,
    withholdTaxAfterDiscount: input.withholdTaxAfterDiscount ?? d.withholdTaxAfterDiscount
  }
}

function buildHeaderPercents(input: PurchaseInvoiceInput) {
  return {
    headerCashDiscountPercent: numOrZero(input.headerCashDiscountPercent),
    headerSeasonalDiscountPercent: numOrZero(input.headerSeasonalDiscountPercent),
    headerQuantityDiscountPercent: numOrZero(input.headerQuantityDiscountPercent),
    headerSpecialDiscountPercent: numOrZero(input.headerSpecialDiscountPercent),
    headerSalesTaxPercent: numOrZero(input.headerSalesTaxPercent),
    headerAddRatioTaxPercent: numOrZero(input.headerAddRatioTaxPercent),
    headerWithholdTaxPercent: numOrZero(input.headerWithholdTaxPercent),
    masterNotes: trimStr(input.masterNotes)
  }
}

export function buildPurchaseInvoice(
  input: PurchaseInvoiceInput,
  defaults: ClinicDefaults,
  referenceDate?: Date
): PurchaseInvoice {
  const identity = buildHeaderIdentity(input, defaults, referenceDate)
  const org = buildHeaderDocumentsAndOrg(input, defaults)
  const rates = buildHeaderCurrencyAndPolicy(input, defaults)
  const percents = buildHeaderPercents(input)
  const policy: CalculationPolicy = {
    cumulativeDiscount: rates.cumulativeDiscount,
    salesTaxAfterDiscount: rates.salesTaxAfterDiscount,
    withholdTaxAfterDiscount: rates.withholdTaxAfterDiscount,
    currencyRate: rates.currencyRate
  }
  const lines = input.lines.map((line, index) => buildLine(line, index + 1, policy))
  return recalculateInvoice({
    ...identity,
    ...org,
    ...rates,
    ...percents,
    lines,
    totals: ZERO_TOTALS
  })
}
