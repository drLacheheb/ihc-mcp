import { sanitizeDownloadFilename } from '@ihc/erp-core'

export type InvoicePdfDocumentType = 'invoice' | 'inventory_receipt'
export type ReportLanguage = 'en' | 'fr' | 'ar'

export function defaultInvoicePdfFilename(
  documentType: InvoicePdfDocumentType,
  recordId: number,
  language: ReportLanguage
): string {
  const prefix = documentType === 'invoice' ? 'purchase-invoice' : 'inventory-receipt'
  return `${prefix}-${String(recordId)}-${language}.pdf`
}

export function resolvePdfFilename(requested: string | undefined, fallback: string): string {
  const cleaned = requested ? sanitizeDownloadFilename(requested, fallback) : fallback
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`
}
