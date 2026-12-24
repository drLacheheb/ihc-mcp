import { McpDomainError } from './errors'
import { startsWithPdfMagic, validatePdfBytes } from './files'
import type { ErpHttpSession } from './http-session'

export type FastReportLanguage = 'en' | 'fr' | 'ar'

export interface FastReportPdfRequest {
  readonly key: string
  readonly params: Record<string, string | number | undefined>
  readonly language?: FastReportLanguage | undefined
}

const PREVIEW_OBJECT_RE = /previewobject=([a-zA-Z0-9_-]+)/i
const ASYNC_OBJECT_RE = /FastReport\.Export\.axd\?[^'"\s>]*\bobject=([a-zA-Z0-9_-]+)/i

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

async function resolvePreviewObjectId(
  session: ErpHttpSession,
  initialHtml: string,
  key: string
): Promise<string> {
  const direct = PREVIEW_OBJECT_RE.exec(initialHtml)?.[1]
  if (direct) {
    return direct
  }
  const asyncObject = ASYNC_OBJECT_RE.exec(initialHtml)?.[1]
  if (!asyncObject) {
    throw new McpDomainError(
      'PROTOCOL',
      `ERP report "${key}" did not return a FastReport preview token.`,
      'Verify the transaction ID exists and the logged-in account has permission to print this report.'
    )
  }
  const prepared = await session.requestRaw({
    method: 'GET',
    path: '/Reporting/FastReport.Export.axd',
    params: { object: asyncObject },
    accept: 'text/html, */*',
    context: `FastReport prepare (${key})`
  })
  const preparedHtml = decodeText(prepared.bytes)
  const previewId = PREVIEW_OBJECT_RE.exec(preparedHtml)?.[1] ?? asyncObject
  return previewId
}

async function fetchPdfByPreviewId(
  session: ErpHttpSession,
  previewObject: string,
  key: string
): Promise<Uint8Array> {
  const exported = await session.requestRaw({
    method: 'GET',
    path: '/Reporting/FastReport.Export.axd',
    params: { previewobject: previewObject, export_pdf: '1' },
    accept: 'application/pdf, */*',
    context: `FastReport export_pdf (${key})`
  })
  if (startsWithPdfMagic(exported.bytes)) {
    return exported.bytes
  }
  const printed = await session.requestRaw({
    method: 'GET',
    path: '/Reporting/FastReport.Export.axd',
    params: { previewobject: previewObject, print_pdf: '1' },
    accept: 'application/pdf, */*',
    context: `FastReport print_pdf (${key})`
  })
  validatePdfBytes(printed.bytes, key)
  return printed.bytes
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
  const previewObject = await resolvePreviewObjectId(session, html, request.key)
  return fetchPdfByPreviewId(session, previewObject, request.key)
}
