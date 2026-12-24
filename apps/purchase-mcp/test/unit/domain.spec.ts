import { describe, expect, it } from 'vitest'

import {
  buildPurchaseInvoice,
  buildPurchaseInvoiceFormBody,
  buildPurchaseInvoiceFormPairs,
  calculateLineAmounts,
  DEFAULT_CLINIC_IDS,
  isoToDmy,
  normalizeIsoDate,
  type PurchaseInvoice,
  serializeNestedForm,
  validateInvoiceLocally
} from '../../src/domain'

function sampleInvoice(): PurchaseInvoice {
  return buildPurchaseInvoice(
    {
      supplierId: 42,
      supplierName: 'PharmaDist DZ',
      supplierInv: 'FAC-2026-0099',
      poNumberManual: 'PO-88',
      invoiceDate: '2026-12-24',
      invoiceDueDate: '2027-01-23',
      warehouseName: 'Central Store',
      recipientName: 'Pharmacy',
      masterNotes: 'Urgent',
      lines: [
        {
          itemId: 3001,
          itemCode: 'MED-01',
          itemName: 'Amoxicillin 1g',
          isExpired: true,
          expiredPeriod: 6,
          expiredPeriodCategory: 'Month',
          uomId: 1,
          uomName: 'Box',
          quantity: 20,
          unitPrice: 350,
          salesTaxPercent: 9,
          batch: 'B22',
          lott: 'L99',
          expiryDate: '2028-06-30'
        }
      ]
    },
    DEFAULT_CLINIC_IDS
  )
}

describe('ERP domain rules', () => {
  it('computes non-cumulative discounts with tax after discount', () => {
    const res = calculateLineAmounts(
      {
        quantity: 10,
        unitPrice: 100,
        cashDiscountPercent: 10,
        seasonalDiscountPercent: 5,
        salesTaxPercent: 19,
        withholdTaxPercent: 2
      },
      {
        cumulativeDiscount: false,
        salesTaxAfterDiscount: true,
        withholdTaxAfterDiscount: true,
        currencyRate: 1
      }
    )
    expect(res.totalPrice).toBe(1000)
    expect(res.cashDiscount).toBe(100)
    expect(res.seasonalDiscount).toBe(50)
    expect(res.salesTax).toBe(161.5)
    expect(res.withholdTax).toBe(17)
    expect(res.net).toBe(994.5)
  })

  it('computes cumulative discounts with tax before discount and currency rate', () => {
    const res = calculateLineAmounts(
      {
        quantity: 10,
        unitPrice: 100,
        cashDiscountPercent: 10,
        seasonalDiscountPercent: 10,
        salesTaxPercent: 19
      },
      {
        cumulativeDiscount: true,
        salesTaxAfterDiscount: false,
        withholdTaxAfterDiscount: false,
        currencyRate: 1.5
      }
    )
    expect(res.cashDiscount).toBe(100)
    expect(res.seasonalDiscount).toBe(90)
    expect(res.salesTax).toBe(190)
    expect(res.net).toBe(1000)
    expect(res.netEquivalent).toBe(1500)
  })

  it('encodes nested dot-notation payload with dd/MM/yyyy dates and zero duplicate keys', () => {
    const dotEncoded = serializeNestedForm({
      models: [{ Id: 0, Status: 'newRow', Item: { Id: 55, IsExpired: true } }]
    })
    const dotParams = new URLSearchParams(dotEncoded)
    expect(dotParams.get('models[0].Item.Id')).toBe('55')
    expect(dotParams.get('models[0].Item.IsExpired')).toBe('true')

    const invoice = sampleInvoice()
    const pairs = buildPurchaseInvoiceFormPairs(invoice)
    const keys = pairs.map(([k]) => k)
    expect(new Set(keys).size).toBe(keys.length)

    const body = new URLSearchParams(buildPurchaseInvoiceFormBody(invoice))
    expect(body.get('InvoiceDate')).toBe('24/12/2026')
    expect(body.get('Invoice_Date')).toBe('24/12/2026')
    expect(body.get('InvoiceDueDate')).toBe('23/01/2027')
    expect(body.get('models[0].ExpiryDate')).toBe('30/06/2028')
    expect(body.get('models[0].Warehouse.Id')).toBe('144')
    expect(body.get('InvoiceNet')).toBe('7630')
  })

  it('normalizes ISO and DMY dates and validates expiry constraints', () => {
    expect(normalizeIsoDate('24/12/2026')).toBe('2026-12-24')
    expect(isoToDmy('2026-12-24')).toBe('24/12/2026')

    const invoice = sampleInvoice()
    const firstLine = invoice.lines[0]
    expect(firstLine).toBeDefined()
    const missingExpiry: PurchaseInvoice = {
      ...invoice,
      lines: firstLine ? [{ ...firstLine, expiryDate: null }] : []
    }
    const res = validateInvoiceLocally(missingExpiry)
    expect(res.errors.some((e) => e.code === 'missing_expiry_date')).toBe(true)
  })

  it('serializes edit payloads with edited, newRow, and deleted lines excluding deleted from totals', () => {
    const edited = buildPurchaseInvoice(
      {
        transactionId: 8471,
        supplierId: 42,
        supplierInv: 'FAC-8471',
        invoiceDate: '2026-12-24',
        lines: [
          { detailId: 501, status: 'edited', itemId: 3001, uomId: 1, quantity: 2, unitPrice: 100 },
          { detailId: 502, status: 'deleted' },
          { itemId: 3002, uomId: 1, quantity: 3, unitPrice: 50 }
        ]
      },
      DEFAULT_CLINIC_IDS
    )
    expect(edited.totals.lineCount).toBe(2)
    expect(edited.totals.invoiceNet).toBe(350)
    expect(validateInvoiceLocally(edited).errors).toHaveLength(0)

    const body = new URLSearchParams(buildPurchaseInvoiceFormBody(edited, { oper: 'edit' }))
    expect(body.get('Id')).toBe('8471')
    expect(body.get('oper')).toBe('edit')
    expect(body.get('models[0].Id')).toBe('501')
    expect(body.get('models[0].Status')).toBe('edited')
    expect(body.get('models[1].Id')).toBe('502')
    expect(body.get('models[1].Status')).toBe('deleted')
    expect(body.get('models[2].Id')).toBe('0')
    expect(body.get('models[2].Status')).toBe('newRow')
  })

  it.each([
    {
      cumulative: false,
      salesAfter: true,
      withholdAfter: true,
      salesTax: 161.5,
      withholdTax: 17,
      net: 994.5
    },
    {
      cumulative: false,
      salesAfter: false,
      withholdAfter: false,
      salesTax: 190,
      withholdTax: 20,
      net: 1020
    },
    {
      cumulative: false,
      salesAfter: true,
      withholdAfter: false,
      salesTax: 161.5,
      withholdTax: 20,
      net: 991.5
    },
    {
      cumulative: false,
      salesAfter: false,
      withholdAfter: true,
      salesTax: 190,
      withholdTax: 17,
      net: 1023
    },
    {
      cumulative: true,
      salesAfter: true,
      withholdAfter: true,
      salesTax: 162.45,
      withholdTax: 17.1,
      net: 1000.35
    },
    {
      cumulative: true,
      salesAfter: false,
      withholdAfter: false,
      salesTax: 190,
      withholdTax: 20,
      net: 1025
    },
    {
      cumulative: true,
      salesAfter: true,
      withholdAfter: false,
      salesTax: 162.45,
      withholdTax: 20,
      net: 997.45
    },
    {
      cumulative: true,
      salesAfter: false,
      withholdAfter: true,
      salesTax: 190,
      withholdTax: 17.1,
      net: 1027.9
    }
  ])(
    'matches ERP net math for cumulative=$cumulative salesAfter=$salesAfter withholdAfter=$withholdAfter',
    (c) => {
      const res = calculateLineAmounts(
        {
          quantity: 10,
          unitPrice: 100,
          cashDiscountPercent: 10,
          seasonalDiscountPercent: 5,
          salesTaxPercent: 19,
          withholdTaxPercent: 2
        },
        {
          cumulativeDiscount: c.cumulative,
          salesTaxAfterDiscount: c.salesAfter,
          withholdTaxAfterDiscount: c.withholdAfter,
          currencyRate: 1
        }
      )
      expect(res.salesTax).toBe(c.salesTax)
      expect(res.withholdTax).toBe(c.withholdTax)
      expect(res.net).toBe(c.net)
    }
  )
})
