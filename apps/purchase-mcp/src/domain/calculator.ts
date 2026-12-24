import type {
  ComputedLineAmounts,
  InvoiceLineInput,
  InvoiceTotals,
  PurchaseInvoice,
  PurchaseInvoiceLine
} from './types'

export interface CalculationPolicy {
  readonly cumulativeDiscount: boolean
  readonly salesTaxAfterDiscount: boolean
  readonly withholdTaxAfterDiscount: boolean
  readonly currencyRate: number
  readonly applyBonusQuantity?: boolean | undefined
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function round4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10_000) / 10_000
}

interface DiscountAmounts {
  readonly cash: number
  readonly seasonal: number
  readonly quantity: number
  readonly special: number
}

function computeDiscounts(
  gross: number,
  line: InvoiceLineInput,
  cumulative: boolean
): DiscountAmounts {
  const cashPct = (line.cashDiscountPercent ?? 0) / 100
  const seasonalPct = (line.seasonalDiscountPercent ?? 0) / 100
  const qtyPct = (line.quantityDiscountPercent ?? 0) / 100
  const specialPct = (line.specialDiscountPercent ?? 0) / 100
  const cash = round2(gross * cashPct)
  if (!cumulative) {
    return {
      cash,
      seasonal: round2(gross * seasonalPct),
      quantity: round2(gross * qtyPct),
      special: round2(gross * specialPct)
    }
  }
  const seasonal = round2((gross - cash) * seasonalPct)
  const quantity = round2((gross - cash - seasonal) * qtyPct)
  const special = round2((gross - cash - seasonal - quantity) * specialPct)
  return { cash, seasonal, quantity, special }
}

function resolveBillableQuantity(line: InvoiceLineInput, policy: CalculationPolicy): number {
  if (
    policy.applyBonusQuantity === true &&
    typeof line.quantityBeforeBonus === 'number' &&
    line.quantityBeforeBonus > 0
  ) {
    return line.quantityBeforeBonus
  }
  return line.quantity ?? 0
}

export function calculateLineAmounts(
  line: InvoiceLineInput,
  policy: CalculationPolicy
): ComputedLineAmounts {
  const billableQuantity = resolveBillableQuantity(line, policy)
  const gross = (line.unitPrice ?? 0) * billableQuantity
  const totalPrice = round2(gross)
  const discounts = computeDiscounts(gross, line, policy.cumulativeDiscount)
  const afterDiscounts =
    totalPrice - (discounts.cash + discounts.seasonal + discounts.quantity + discounts.special)

  const salesTaxBase = policy.salesTaxAfterDiscount ? afterDiscounts : totalPrice
  const withholdBase = policy.withholdTaxAfterDiscount ? afterDiscounts : totalPrice
  const salesTax = round2(salesTaxBase * ((line.salesTaxPercent ?? 0) / 100))
  const addRatioTax = round2(withholdBase * ((line.addRatioTaxPercent ?? 0) / 100))
  const withholdTax = round2(withholdBase * ((line.withholdTaxPercent ?? 0) / 100))
  const net = round2(afterDiscounts + salesTax - withholdTax + addRatioTax)
  const rate = policy.currencyRate > 0 ? policy.currencyRate : 1

  return {
    billableQuantity,
    totalPrice,
    cashDiscount: discounts.cash,
    seasonalDiscount: discounts.seasonal,
    quantityDiscount: discounts.quantity,
    specialDiscount: discounts.special,
    salesTax,
    addRatioTax,
    withholdTax,
    net,
    totalPriceEquivalent: round4(totalPrice * rate),
    netEquivalent: round4(net * rate)
  }
}

function sumField(
  lines: readonly PurchaseInvoiceLine[],
  pick: (c: ComputedLineAmounts) => number
): number {
  return lines.reduce((acc, line) => acc + pick(line.computed), 0)
}

export function aggregateTotals(lines: readonly PurchaseInvoiceLine[]): InvoiceTotals {
  const active = lines.filter((line) => line.status !== 'deleted')
  const totalCashDiscount = round2(sumField(active, (c) => c.cashDiscount))
  const totalSeasonalDiscount = round2(sumField(active, (c) => c.seasonalDiscount))
  const totalQuantityDiscount = round2(sumField(active, (c) => c.quantityDiscount))
  const totalSpecialDiscount = round2(sumField(active, (c) => c.specialDiscount))
  return {
    lineCount: active.length,
    totalInvoice: round2(sumField(active, (c) => c.totalPrice)),
    totalCashDiscount,
    totalSeasonalDiscount,
    totalQuantityDiscount,
    totalSpecialDiscount,
    totalDiscounts: round2(
      totalCashDiscount + totalSeasonalDiscount + totalQuantityDiscount + totalSpecialDiscount
    ),
    totalSalesTax: round2(sumField(active, (c) => c.salesTax)),
    totalAddRatioTax: round2(sumField(active, (c) => c.addRatioTax)),
    totalWithholdTax: round2(sumField(active, (c) => c.withholdTax)),
    invoiceNet: round2(sumField(active, (c) => c.net)),
    invoiceTotalEquivalent: round4(sumField(active, (c) => c.totalPriceEquivalent)),
    invoiceNetEquivalent: round4(sumField(active, (c) => c.netEquivalent))
  }
}

export function recalculateInvoice(invoice: PurchaseInvoice): PurchaseInvoice {
  const policy: CalculationPolicy = {
    cumulativeDiscount: invoice.cumulativeDiscount,
    salesTaxAfterDiscount: invoice.salesTaxAfterDiscount,
    withholdTaxAfterDiscount: invoice.withholdTaxAfterDiscount,
    currencyRate: invoice.currencyRate
  }
  const lines = invoice.lines.map((line) => ({
    ...line,
    computed: calculateLineAmounts(line, policy)
  }))
  return { ...invoice, lines, totals: aggregateTotals(lines) }
}
