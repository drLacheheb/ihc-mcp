import { McpDomainError } from './errors'

const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d] as const

export function startsWithPdfMagic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC_BYTES.length) {
    return false
  }
  return PDF_MAGIC_BYTES.every((expected, index) => bytes[index] === expected)
}

export function validatePdfBytes(bytes: Uint8Array, label: string): void {
  if (bytes.byteLength === 0) {
    throw new McpDomainError(
      'PROTOCOL',
      `Downloaded PDF is empty (${label}).`,
      'Verify the transaction ID exists and the logged-in ERP account has permission to print this report.'
    )
  }
  if (!startsWithPdfMagic(bytes)) {
    throw new McpDomainError(
      'PROTOCOL',
      `ERP returned non-PDF content (missing %PDF- header) for ${label}.`,
      'Verify the ERP report template exists and your user account has print permissions.'
    )
  }
}

function extractLastPathSegment(rawName: string): string {
  const normalized = rawName.replaceAll('\\', '/')
  const segments = normalized.split('/').filter((segment) => segment.length > 0)
  return segments.at(-1) ?? ''
}

export function sanitizeDownloadFilename(rawName: string, fallbackName: string): string {
  const segment = extractLastPathSegment(rawName)
  const cleaned = segment.replaceAll('\r', '').replaceAll('\n', '').replaceAll('\0', '').trim()
  if (cleaned.length === 0 || cleaned === '.' || cleaned === '..') {
    return fallbackName
  }
  return cleaned
}
