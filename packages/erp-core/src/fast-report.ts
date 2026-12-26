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
const SUBKEY_SELECT_RE = /<select\b[^>]*\bname\s*=\s*["']subKey["'][^>]*>([\s\S]*?)<\/select>/i
const OPTION_TAG_RE = /<option\b([^>]*)>/gi
const HIDDEN_INPUT_RE = /<input\b[^>]*>/gi
const ATTR_NAME_RE = /\bname\s*=\s*(?:"([^"]*)"|'([^']*)')/i
const ATTR_VALUE_RE = /\bvalue\s*=\s*(?:"([^"]*)"|'([^']*)')/i
const ATTR_TYPE_RE = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)')/i

interface SubKeySelectInfo {
  readonly values: readonly string[]
  readonly selectedValue: string
}

function decodeText(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes)
}

function readAttr(regex: RegExp, text: string): string | null {
  const match = regex.exec(text)
  if (!match) {
    return null
  }
  return match[1] ?? match[2] ?? ''
}

function parseSubKeySelect(html: string): SubKeySelectInfo | null {
  const inner = SUBKEY_SELECT_RE.exec(html)?.[1]
  if (inner === undefined) {
    return null
  }
  const values: string[] = []
  let explicitSelected: string | null = null
  for (const match of inner.matchAll(OPTION_TAG_RE)) {
    const attrs = match[1] ?? ''
    const val = (readAttr(ATTR_VALUE_RE, attrs) ?? '').toLowerCase()
    values.push(val)
    if (/\bselected\b/i.test(attrs)) {
      explicitSelected = val
    }
  }
  if (values.length === 0) {
    return null
  }
  return { values, selectedValue: explicitSelected ?? values[0] ?? '' }
}

function extractHiddenInputs(html: string): URLSearchParams {
  const form = new URLSearchParams()
  for (const match of html.matchAll(HIDDEN_INPUT_RE)) {
    const tag = match[0]
    if ((readAttr(ATTR_TYPE_RE, tag) ?? '').toLowerCase() !== 'hidden') {
      continue
    }
    const name = readAttr(ATTR_NAME_RE, tag)
    if (name) {
      form.set(name, readAttr(ATTR_VALUE_RE, tag) ?? '')
    }
  }
  return form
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

async function selectLanguageTemplate(
  session: ErpHttpSession,
  params: {
    readonly key: string
    readonly query: Record<string, string | number | undefined>
    readonly html: string
    readonly language: FastReportLanguage | undefined
  }
): Promise<string> {
  if (!params.language) {
    return params.html
  }
  const targetValue = params.language === 'en' ? '' : params.language
  const select = parseSubKeySelect(params.html)
  if (!select || select.selectedValue === targetValue || !select.values.includes(targetValue)) {
    return params.html
  }
  const form = extractHiddenInputs(params.html)
  form.set('__EVENTTARGET', 'subKey')
  form.set('__EVENTARGUMENT', '')
  form.set('subKey', targetValue)
  const post = await session.requestRaw({
    method: 'POST',
    path: '/Reporting/Report.aspx',
    params: params.query,
    formBody: form.toString(),
    accept: 'text/html, application/xhtml+xml, */*',
    context: `Reporting/Report.aspx postback (${params.key}:${params.language})`
  })
  const postHtml = decodeText(post.bytes)
  assertReportPageFound(post.location, postHtml, params.key)
  return postHtml
}

export async function fetchFastReportPdf(
  session: ErpHttpSession,
  request: FastReportPdfRequest
): Promise<Uint8Array> {
  const query: Record<string, string | number | undefined> = {
    key: request.key,
    ...request.params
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
  const initialHtml = decodeText(page.bytes)
  assertReportPageFound(page.location, initialHtml, request.key)
  const selectedHtml = await selectLanguageTemplate(session, {
    key: request.key,
    query,
    html: initialHtml,
    language: request.language
  })
  const preparedHtml = await resolvePreparedHtml(session, selectedHtml, request.key)
  return fetchPdfFromPreparedHtml(session, preparedHtml, request.key)
}
