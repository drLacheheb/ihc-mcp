import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { buildPurchaseInvoice, DEFAULT_CLINIC_IDS, McpDomainError } from '../../src/domain'
import { HttpErpGateway, NodeLocalFileGateway } from '../../src/infrastructure'
import { mapLookupOption } from '../../src/infrastructure/purchase-mappers'

const tempDirs: string[] = []

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      await rm(dir, { recursive: true, force: true })
    }
  }
})

function jsonResponse(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', ...headers }
  })
}

function resolveRequestUrl(input: string | URL | Request): URL {
  if (typeof input === 'string') {
    return new URL(input)
  }
  return new URL(input instanceof URL ? input.href : input.url)
}

function readFormBody(init: RequestInit | undefined): URLSearchParams {
  const raw = typeof init?.body === 'string' ? init.body : ''
  return new URLSearchParams(raw)
}

function renderReportPageHtml(selected: string): string {
  const opt = (val: string, label: string) =>
    `<option${selected === val ? ' selected="selected"' : ''} value="${val}">${label}</option>`
  const preview = `prev-${selected || 'en'}`
  return [
    '<html><form>',
    '<input type="hidden" name="__VIEWSTATE" value="vs-token" />',
    '<input type="hidden" name="__EVENTVALIDATION" value="ev-token" />',
    `<select name="subKey">${opt('', 'default')}${opt('ar', 'AR')}${opt('fr', 'FR')}</select>`,
    `<script>frRequestServer('FastReport.Export.axd?previewobject=${preview}');</script>`,
    '</form></html>'
  ].join('')
}

function handleFastReportExport(url: URL): Response | null {
  if (url.pathname === '/Reporting/FastReport.Export.axd') {
    const preview = url.searchParams.get('previewobject') ?? 'prev-ar'
    if (url.searchParams.get('export_pdf') === '1') {
      return new Response(null, {
        status: 302,
        headers: { location: `/FastReport.Export.axd?ID=dl-${preview}&displayinline=False` }
      })
    }
    return new Response(
      `window.open('FastReport.Export.axd?previewobject=${preview}&export_pdf=1&s=2503')`,
      { status: 200, headers: { 'content-type': 'text/html' } }
    )
  }
  if (url.pathname === '/FastReport.Export.axd') {
    const id = url.searchParams.get('ID') ?? 'unknown'
    return new Response(`%PDF-1.5\n%${id}\n%%EOF`, {
      status: 200,
      headers: { 'content-type': 'application/pdf' }
    })
  }
  return null
}

function handleReportRoute(url: URL, init: RequestInit | undefined): Response | null {
  if (url.pathname === '/TbApInvoice/MastersQuery') {
    return jsonResponse({ MiniMasters: [{ Id: 8471, InvDocNum: 12, InvBF: 30 }] })
  }
  if (url.pathname === '/InventoryDailyTransactionsList/QueryMasters') {
    return jsonResponse({ MiniMasters: [{ Id: 4401, Dn: 12, Bf: 30 }] })
  }
  if (url.pathname === '/Reporting/Report.aspx') {
    const selected = init?.method === 'POST' ? (readFormBody(init).get('subKey') ?? '') : 'ar'
    return new Response(renderReportPageHtml(selected), {
      status: 200,
      headers: { 'content-type': 'text/html' }
    })
  }
  return handleFastReportExport(url)
}

function handleAuthorizedRoute(url: URL, init: RequestInit | undefined): Response {
  const reportResp = handleReportRoute(url, init)
  if (reportResp) {
    return reportResp
  }
  const { pathname } = url
  if (pathname === '/Lookup2/BranchesList') {
    return jsonResponse([{ Id: 1, Name: 'IHC', Code: 'BR01' }])
  }
  if (pathname === '/Contact/ContactsSupplierAll') {
    return jsonResponse([
      { Id: 42, Name: 'PharmaDist DZ', Code: 'SUP-042', Organization: 'PharmaDist' }
    ])
  }
  if (pathname === '/APTransaction/ValidateInvoiceRedundancy') {
    const dup = readFormBody(init).get('invoiceNumber') === 'DUP-001'
    return jsonResponse(dup ? { status: false, message: 'Duplicate invoice' } : { status: true })
  }
  if (pathname === '/APTransaction/IsPostedApInvoice') {
    return jsonResponse(false)
  }
  if (pathname === '/APTransaction/APInvoiceMasterEditDataRefactor') {
    const oper = readFormBody(init).get('oper')
    if (oper === 'del') {
      return jsonResponse({ status: true, doneMessage: null, type: 200 })
    }
    return jsonResponse({ status: true, message: 'Purchase invoice updated successfully' })
  }
  return new Response('Not found', { status: 404 })
}

function handleLogOnRoute(
  method: string,
  init: RequestInit | undefined,
  onPost: () => void
): Response {
  if (method === 'GET') {
    return new Response('<html><div id="divLogin"></div></html>', {
      status: 200,
      headers: { 'set-cookie': 'ERP_SessionId=init-1; Path=/' }
    })
  }
  onPost()
  const params = readFormBody(init)
  const validFlags = params.get('rememberMe') === '1' && params.get('usingAD') === '0'
  const valid =
    validFlags && params.get('userName') === 'buyer1' && params.get('password') === 'ok-pass'
  return valid
    ? jsonResponse({ status: true }, { 'set-cookie': 'ERP_SessionId=auth-999; Path=/' })
    : jsonResponse({ status: false, message: 'Invalid user name or password' })
}

function createStubFetch() {
  let loginCalls = 0
  let expireNext = false

  const fetchImpl: typeof fetch = (input, init) => {
    const url = resolveRequestUrl(input)
    const method = init?.method ?? 'GET'
    const cookie = new Headers(init?.headers).get('cookie') ?? ''

    if (url.pathname === '/Account/LogOn') {
      return Promise.resolve(
        handleLogOnRoute(method, init, () => {
          loginCalls += 1
        })
      )
    }
    if (expireNext || !cookie.includes('ERP_SessionId=auth-999')) {
      expireNext = false
      return Promise.resolve(
        new Response(null, { status: 302, headers: { location: '/Account/LogOn?ReturnUrl=/' } })
      )
    }
    return Promise.resolve(handleAuthorizedRoute(url, init))
  }

  return {
    fetchImpl,
    getLoginCalls: () => loginCalls,
    triggerSessionExpiry: () => {
      expireNext = true
    }
  }
}

describe('HttpErpGateway', () => {
  it('rejects bad credentials and transparently re-authenticates after session redirect', async () => {
    const stub = createStubFetch()
    const bad = new HttpErpGateway({
      baseUrl: 'http://mock-erp.local:800',
      username: 'buyer1',
      password: 'wrong',
      fetchImpl: stub.fetchImpl
    })
    await expect(bad.searchSuppliers({ text: 'pharma' })).rejects.toThrow(/Invalid user name/)

    const good = new HttpErpGateway({
      baseUrl: 'http://mock-erp.local:800',
      username: 'buyer1',
      password: 'ok-pass',
      fetchImpl: stub.fetchImpl
    })
    const conn = await good.checkConnection()
    expect(conn.authenticated).toBe(true)
    expect(conn.branches).toHaveLength(1)

    stub.triggerSessionExpiry()
    const suppliers = await good.searchSuppliers({ text: 'pharma' })
    expect(suppliers[0]?.id).toBe(42)
    expect(stub.getLoginCalls()).toBe(3)

    const dup = await good.validateInvoiceRedundancy({ supplierId: 42, supplierInv: 'DUP-001' })
    expect(dup.isUnique).toBe(false)
  })

  it('rejects malformed non-object ERP lookup payloads with a PROTOCOL error', () => {
    expect(() => mapLookupOption('corrupted-row')).toThrow(McpDomainError)
  })

  it('checks posted status, updates with oper=edit, and deletes with oper=del', async () => {
    const stub = createStubFetch()
    const gw = new HttpErpGateway({
      baseUrl: 'http://mock-erp.local:800',
      username: 'buyer1',
      password: 'ok-pass',
      fetchImpl: stub.fetchImpl
    })
    expect(await gw.isInvoicePosted(8471)).toBe(false)

    const invoice = buildPurchaseInvoice(
      {
        transactionId: 8471,
        supplierId: 42,
        lines: [{ detailId: 501, itemId: 3002, uomId: 1, quantity: 2, unitPrice: 100 }]
      },
      DEFAULT_CLINIC_IDS
    )
    const upd = await gw.updatePurchaseInvoice({
      transactionId: 8471,
      invoice,
      continueToSave: false
    })
    expect(upd.status).toBe(true)

    const del = await gw.deletePurchaseInvoice(8471)
    expect(del.status).toBe(true)
    expect(del.message).toContain('deleted')
  })

  it('downloads FastReport PDFs across async prepare + export_pdf and writes locally', async () => {
    const stub = createStubFetch()
    const gw = new HttpErpGateway({
      baseUrl: 'http://mock-erp.local:800',
      username: 'buyer1',
      password: 'ok-pass',
      fetchImpl: stub.fetchImpl
    })
    const invId = await gw.findLinkedInventoryTransactionId(8471)
    expect(invId).toBe(4401)

    const frBytes = await gw.downloadReportPdf({
      documentType: 'inventory_receipt',
      recordId: invId ?? 0,
      language: 'fr'
    })
    const enBytes = await gw.downloadReportPdf({
      documentType: 'invoice',
      recordId: 8471,
      language: 'en'
    })
    const arBytes = await gw.downloadReportPdf({
      documentType: 'invoice',
      recordId: 8471,
      language: 'ar'
    })
    expect(new TextDecoder().decode(frBytes)).toContain('%dl-prev-fr')
    expect(new TextDecoder().decode(enBytes)).toContain('%dl-prev-en')
    expect(new TextDecoder().decode(arBytes)).toContain('%dl-prev-ar')

    const outDir = await mkdtemp(join(tmpdir(), 'ihc-pdf-'))
    tempDirs.push(outDir)
    const saved = await new NodeLocalFileGateway().writeDownload({
      outputDir: outDir,
      filename: 'receipt-4401.pdf',
      bytes: frBytes,
      contentType: 'application/pdf'
    })
    expect(saved.sizeBytes).toBe(frBytes.byteLength)
    expect(saved.savedPath).toContain('receipt-4401.pdf')
  })
})
