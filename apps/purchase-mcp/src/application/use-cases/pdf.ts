import {
  defaultInvoicePdfFilename,
  type InvoicePdfDocumentType,
  McpDomainError,
  type ReportLanguage,
  resolvePdfFilename,
  validatePdfBytes
} from '../../domain'
import type { IErpGateway, ILocalFileGateway } from '../ports'

export interface DownloadInvoicePdfInput {
  readonly documentType: InvoicePdfDocumentType
  readonly transactionId?: number | undefined
  readonly inventoryTransactionId?: number | undefined
  readonly language?: ReportLanguage | undefined
  readonly outputDir: string
  readonly filename?: string | undefined
}

export interface DownloadInvoicePdfResult {
  readonly documentType: InvoicePdfDocumentType
  readonly language: ReportLanguage
  readonly recordId: number
  readonly savedPath: string
  readonly filename: string
  readonly sizeBytes: number
  readonly contentType: string
}

export interface PdfUseCases {
  downloadInvoicePdf: (input: DownloadInvoicePdfInput) => Promise<DownloadInvoicePdfResult>
}

export interface PdfUseCasesDeps {
  readonly erp: IErpGateway
  readonly files: ILocalFileGateway
}

async function resolveTargetRecordId(
  erp: IErpGateway,
  input: DownloadInvoicePdfInput
): Promise<number> {
  if (input.documentType === 'invoice') {
    if (!input.transactionId) {
      throw new McpDomainError(
        'VALIDATION',
        'transactionId is required when documentType="invoice".',
        'Pass the ERP Purchase Invoice ID returned by ihc_create_purchase_invoice or ihc_inspect_invoices.'
      )
    }
    return input.transactionId
  }
  if (input.inventoryTransactionId) {
    return input.inventoryTransactionId
  }
  if (!input.transactionId) {
    throw new McpDomainError(
      'VALIDATION',
      'Pass either inventoryTransactionId or transactionId when documentType="inventory_receipt".'
    )
  }
  const linkedId = await erp.findLinkedInventoryTransactionId(input.transactionId)
  if (!linkedId) {
    throw new McpDomainError(
      'NOT_FOUND',
      `Purchase invoice ${String(input.transactionId)} has no linked inventory receipt document.`,
      'Create an inventory receipt first or pass inventoryTransactionId directly.'
    )
  }
  return linkedId
}

export function createPdfUseCases(deps: PdfUseCasesDeps): PdfUseCases {
  return {
    async downloadInvoicePdf(input) {
      const language: ReportLanguage = input.language ?? 'fr'
      const recordId = await resolveTargetRecordId(deps.erp, input)
      const bytes = await deps.erp.downloadReportPdf({
        documentType: input.documentType,
        recordId,
        language
      })
      validatePdfBytes(bytes, `${input.documentType} #${String(recordId)}`)
      const fallback = defaultInvoicePdfFilename(input.documentType, recordId, language)
      const filename = resolvePdfFilename(input.filename, fallback)
      const saved = await deps.files.writeDownload({
        outputDir: input.outputDir,
        filename,
        bytes,
        contentType: 'application/pdf'
      })
      return {
        documentType: input.documentType,
        language,
        recordId,
        ...saved
      }
    }
  }
}
