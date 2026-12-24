import { describe, expect, it } from 'vitest'

import {
  createInvoiceUseCases,
  createLookupUseCases,
  createPdfUseCases
} from '../../src/application'
import { DEFAULT_CLINIC_IDS, type PurchaseInvoiceInput } from '../../src/domain'
import { FakeErpGateway } from '../mocks/FakeErpGateway'
import { FakeLocalFileGateway } from '../mocks/FakeLocalFileGateway'

function setupUseCases() {
  const erp = new FakeErpGateway()
  const files = new FakeLocalFileGateway()
  return {
    erp,
    files,
    lookups: createLookupUseCases({ erp, defaults: DEFAULT_CLINIC_IDS }),
    invoices: createInvoiceUseCases({ erp, defaults: DEFAULT_CLINIC_IDS }),
    pdfs: createPdfUseCases({ erp, files })
  }
}

function sampleInvoiceInput(supplierInv: string): PurchaseInvoiceInput {
  return {
    supplierId: 42,
    supplierName: 'PharmaDist DZ',
    supplierInv,
    invoiceDate: '2026-12-24',
    lines: [
      {
        itemId: 3001,
        itemCode: 'PH-101',
        itemName: 'Paracetamol 1g',
        isExpired: true,
        expiredPeriod: 6,
        expiredPeriodCategory: 'Month',
        uomId: 1,
        uomName: 'Box',
        quantity: 10,
        unitPrice: 200,
        salesTaxPercent: 9,
        expiryDate: '2027-02-01'
      },
      {
        itemId: 3002,
        itemCode: 'PH-102',
        itemName: 'Sterile Gauze',
        uomId: 1,
        uomName: 'Pack',
        quantity: 5,
        unitPrice: 400,
        salesTaxPercent: 19
      }
    ]
  }
}

describe('ERP application use cases', () => {
  it('resolves suppliers with defaults and items with UOMs and last price', async () => {
    const { lookups } = setupUseCases()
    const sup = await lookups.lookupSuppliers({ query: 'Pharma', includeDefaults: true })
    expect(sup.count).toBe(1)
    expect(sup.contactDefaults).toMatchObject({ PaymentTermId: 3 })

    const items = await lookups.lookupItems({ itemId: 3001, includeUomsAndPrice: true })
    expect(items.checkedUomId).toBe(1)
    expect(items.lastUnitPrice).toBe(120)
  })

  it('flags duplicates and warnings on preview, handles expiry override, and creates inventory doc', async () => {
    const { erp, invoices } = setupUseCases()
    erp.requireExpiryOverride = true

    const dupReport = await invoices.previewInvoice(sampleInvoiceInput('DUP-001'))
    expect(dupReport.isValid).toBe(false)
    expect(dupReport.errors.some((e) => e.code === 'duplicate_supplier_invoice')).toBe(true)
    expect(dupReport.warnings.some((w) => w.code === 'price_variance')).toBe(true)
    expect(dupReport.warnings.some((w) => w.code === 'short_shelf_life')).toBe(true)

    const validInput = sampleInvoiceInput('FAC-2026-999')
    const okReport = await invoices.previewInvoice(validInput)
    expect(okReport.isValid).toBe(true)

    const firstAttempt = await invoices.createInvoice({ ...validInput, confirm: true })
    expect(firstAttempt.needsExpiryOverride).toBe(true)
    expect(firstAttempt.created).toBe(false)

    const finalSubmit = await invoices.createInvoice({
      ...validInput,
      confirm: true,
      continueOnExpiryWarning: true,
      createInventoryDoc: true,
      inventoryBoxFile: 10
    })
    expect(finalSubmit.created).toBe(true)
    expect(finalSubmit.erpTransId).toBe(9001)
    expect(finalSubmit.inventoryDocCreated).toBe(true)
    expect(erp.submittedInvoices).toHaveLength(1)
    expect(erp.inventoryDocs).toHaveLength(1)
  })

  it('blocks unconfirmed submits and supports dry-run mode without posting to live ERP', async () => {
    const { erp, invoices } = setupUseCases()
    erp.dryRun = true

    const input: PurchaseInvoiceInput = {
      supplierId: 42,
      supplierInv: 'DRY-1',
      lines: [{ itemId: 3002, itemName: 'Sterile Gauze', uomId: 1, quantity: 2, unitPrice: 400 }]
    }
    await expect(invoices.createInvoice({ ...input, confirm: false })).rejects.toThrow(
      /confirm must be true/
    )

    const res = await invoices.createInvoice({ ...input, confirm: true, runLiveChecks: false })
    expect(res.dryRun).toBe(true)
    expect(res.created).toBe(false)
    expect(erp.submittedInvoices).toHaveLength(0)
  })

  it('updates and deletes unposted invoices while blocking GL-posted ones', async () => {
    const { erp, invoices } = setupUseCases()
    const baseInput: PurchaseInvoiceInput = {
      supplierId: 42,
      supplierInv: 'FAC-8471',
      lines: [
        { detailId: 501, status: 'edited', itemId: 3002, uomId: 1, quantity: 3, unitPrice: 400 },
        { detailId: 502, status: 'deleted' }
      ]
    }
    await expect(
      invoices.updateInvoice({ ...baseInput, transactionId: 7777, confirm: true })
    ).rejects.toThrow(/GL-posted/)
    await expect(invoices.deleteInvoice({ transactionId: 7777, confirm: true })).rejects.toThrow(
      /GL-posted/
    )

    const updated = await invoices.updateInvoice({
      ...baseInput,
      transactionId: 8471,
      confirm: true
    })
    expect(updated.updated).toBe(true)
    expect(updated.erpTransId).toBe(8471)
    expect(erp.updatedInvoices).toHaveLength(1)

    const deleted = await invoices.deleteInvoice({ transactionId: 8471, confirm: true })
    expect(deleted.deleted).toBe(true)
    expect(erp.deletedInvoiceIds).toEqual([8471])
  })

  it('downloads invoice and auto-resolved inventory receipt PDFs in fr, ar, or en', async () => {
    const { erp, files, pdfs } = setupUseCases()
    const invPdf = await pdfs.downloadInvoicePdf({
      documentType: 'invoice',
      transactionId: 9001,
      language: 'ar',
      outputDir: '/tmp/ihc-pdfs'
    })
    expect(invPdf.filename).toBe('purchase-invoice-9001-ar.pdf')
    expect(invPdf.recordId).toBe(9001)
    expect(invPdf.sizeBytes).toBeGreaterThan(5)

    const receiptPdf = await pdfs.downloadInvoicePdf({
      documentType: 'inventory_receipt',
      transactionId: 9001,
      language: 'fr',
      outputDir: '/tmp/ihc-pdfs'
    })
    expect(receiptPdf.recordId).toBe(4401)
    expect(receiptPdf.filename).toBe('inventory-receipt-4401-fr.pdf')
    expect(files.written).toHaveLength(2)
    expect(erp.downloadedReports[1]).toEqual({
      documentType: 'inventory_receipt',
      recordId: 4401,
      language: 'fr'
    })

    await expect(
      pdfs.downloadInvoicePdf({
        documentType: 'inventory_receipt',
        transactionId: 9999,
        outputDir: '/tmp/ihc-pdfs'
      })
    ).rejects.toThrow(/no linked inventory receipt/)
  })
})
