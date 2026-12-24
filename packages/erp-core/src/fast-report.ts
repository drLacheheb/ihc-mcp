import { McpDomainError } from './errors'
import { startsWithPdfMagic, validatePdfBytes } from './files'
import type { ErpHttpSession } from './http-session'

export type FastReportLanguage = 'en' | 'fr' | 'ar'

export interface FastReportPdfRequest {
  readonly key: string
  readonly params: Record<string, string | number | undefined>
  readonly language?: FastReportLanguage | undefined
}

const EXPORT_PDF_LINK_RE = /FastReport\.Export\.axd\?([^'"\s<>]*export_pdf=1[^'"\s<>]*)/i
const PRINT_PDF_LINK_RE = /FastReport\.Export\.axd\?([^'"\s<>]*print_pdf=1[^'"\s<>]*)/i
const PREPARE_LINK_RE = /FastReport\.Export\.axd\?((?:previewobject|object)=[a-zA-Z0-9_-]+)/i

function decodeText(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes)
}

function assertReportPageFound(location: string | null, html: string, key: string): void {
  const loc = (location ?? '').toLowerCase()
  if (loc.includes('reportisnotexist') || html.toLowerCase().includes('reportisnotexist')) {
    throw new McpDomainError(
      'NOT_FOUND',
      `ERP report template "${key}" does not exist or is disabled.`,
      'Verify the report key exists in ERP Reporting configuration.'
    )
  }
}

function parseQueryStringToRecord(rawQuery: string): Record<string, string> {
  const cleaned = rawQuery.replaceAll('&amp;', '&')
  const params = new URLSearchParams(cleaned)
  const record: Record<string, string> = {}
  for (const [k, v] of params.entries()) {
    record[k] = v
  }
  return record
}

async function resolvePreparedHtml(
  session: ErpHttpSession,
  initialHtml: string,
  key: string
): Promise<string> {
  if (EXPORT_PDF_LINK_RE.test(initialHtml) || PRINT_PDF_LINK_RE.test(initialHtml)) {
    return initialHtml
  }
  const prepareQuery = PREPARE_LINK_RE.exec(initialHtml)?.[1]
  if (!prepareQuery) {
    throw new McpDomainError(
      'PROTOCOL',
      `ERP report "${key}" did not return a FastReport preview token.`,
      'Verify the transaction ID exists and the logged-in account has permission to print this report.'
    )
  }
  const prepared = await session.requestRaw({
    method: 'GET',
    path: '/Reporting/FastReport.Export.axd',
    params: parseQueryStringToRecord(prepareQuery),
    accept: 'text/html, */*',
    context: `FastReport prepare (${key})`
  })
  return decodeText(prepared.bytes)
}

async function fetchPdfFromPreparedHtml(
  session: ErpHttpSession,
  preparedHtml: string,
  key: string
): Promise<Uint8Array> {
  const exportQuery = EXPORT_PDF_LINK_RE.exec(preparedHtml)?.[1]
  const printQuery = PRINT_PDF_LINK_RE.exec(preparedHtml)?.[1]
  const candidates = [exportQuery, printQuery].filter((q): q is string => Boolean(q))
  if (candidates.length === 0) {
    throw new McpDomainError(
      'PROTOCOL',
      `ERP report "${key}" did not expose a PDF export link.`,
      'Verify PDF export is enabled on the ERP reporting server.'
    )
  }
  let lastBytes: Uint8Array = new Uint8Array()
  for (const rawQuery of candidates) {
    const res = await session.requestRaw({
      method: 'GET',
      path: '/Reporting/FastReport.Export.axd',
      params: parseQueryStringToRecord(rawQuery),
      accept: 'application/pdf, */*',
      followRedirects: true,
      context: `FastReport PDF export (${key})`
    })
    if (startsWithPdfMagic(res.bytes)) {
      return res.bytes
    }
    lastBytes = res.bytes
  }
  validatePdfBytes(lastBytes, key)
  return lastBytes
}

export async function fetchFastReportPdf(
  session: ErpHttpSession,
  request: FastReportPdfRequest
): Promise<Uint8Array> {
  const query: Record<string, string | number | undefined> = {
    key: request.key,
    ...request.params
  }
  if (request.language === 'fr' || request.language === 'ar') {
    query.subkey = request.language
  }
  const page = await session.requestRaw({
    method: 'GET',
    path: '/Reporting/Report.aspx',
    params: query,
    accept: 'text/html, application/xhtml+xml, */*',
    context: `Reporting/Report.aspx (${request.key})`
  })
  if (startsWithPdfMagic(page.bytes)) {
    return page.bytes
  }
  const html = decodeText(page.bytes)
  assertReportPageFound(page.location, html, request.key)
  const preparedHtml = await resolvePreparedHtml(session, html, request.key)
  return fetchPdfFromPreparedHtml(session, preparedHtml, request.key)
}
