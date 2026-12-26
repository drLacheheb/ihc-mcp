import { describe, expect, it } from 'vitest'

import { HttpErpGateway } from '../../src/infrastructure'
import {
  buildArabicSearchVariants,
  buildSelectItemsFilter
} from '../../src/infrastructure/erp-search'

function jsonResponse(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', ...headers }
  })
}

function resolveUrl(input: string | URL | Request): URL {
  if (typeof input === 'string') {
    return new URL(input)
  }
  return new URL(input instanceof URL ? input.href : input.url)
}

const SAMPLE_SELECT_ITEMS = {
  Total: 1,
  Data: [
    {
      Id: 4611,
      Code: 'M0452',
      NameA: 'علب اميره 6 / 22ل',
      NameL: 'علب اميرة 6 / 22ل',
      DefaultUomId: 188,
      DefaultUom: { Id: 188, Name: 'UNIT' },
      PurchaseUomId: null,
      PurchaseUom: null,
      UomGroupId: 128,
      ExpierdPeriod: null,
      ExpierdPeriodCategory: null,
      IsService: false,
      Description: ''
    }
  ]
}

const SAMPLE_BY_ID = [
  {
    Id: 4611,
    Code: 'M0452',
    Name: 'علب اميرة 6 / 22ل',
    IsExpired: true,
    DefaultUomId: 188,
    DefaultUom: 'UNIT',
    UomGroupId: 128,
    UnitRetailPrice: 250
  }
]

function routeSearchRequest(url: URL, init: RequestInit | undefined): Response {
  if (url.pathname === '/Account/LogOn') {
    return init?.method === 'POST'
      ? jsonResponse({ status: true }, { 'set-cookie': 'ERP_SessionId=ok; Path=/' })
      : new Response('<html></html>', { status: 200 })
  }
  if (url.pathname === '/Contact/ContactsSupplierAll') {
    const text = url.searchParams.get('text') ?? ''
    const rows = text.includes('اميره')
      ? [{ Id: 591, Name: 'شركة اميره', Code: 'MF074', Organization: '---' }]
      : []
    return jsonResponse(rows)
  }
  if (url.pathname === '/Item/SelectItems') {
    return jsonResponse(SAMPLE_SELECT_ITEMS)
  }
  if (url.pathname === '/Item/WarehouseItemApLookup') {
    return jsonResponse([
      { Id: 4392, Code: 'M0250', Name: 'ECOMIN', DefaultUomId: 188, DefaultUom: 'UNIT' }
    ])
  }
  return jsonResponse(SAMPLE_BY_ID)
}

function createSearchStubFetch() {
  const seenUrls: string[] = []
  const fetchImpl: typeof fetch = (input, init) => {
    const url = resolveUrl(input)
    seenUrls.push(`${url.pathname}${url.search}`)
    return Promise.resolve(routeSearchRequest(url, init))
  }
  return { fetchImpl, seenUrls }
}

describe('ERP substring and Arabic search', () => {
  it('builds Kendo substring filters with Arabic variants and sanitizes special characters', () => {
    expect(buildArabicSearchVariants('amira')).toEqual(['amira'])
    expect(buildArabicSearchVariants('اميرة')).toEqual(['اميرة', 'اميره', 'أميرة', 'أميره'])

    const latinFilter = buildSelectItemsFilter({ text: "amira'~", onlyInventoryItems: true })
    expect(latinFilter).toBe(
      "IsPurchasable~eq~true~and~IsService~neq~true~and~(NameL~contains~'amira'~or~NameA~contains~'amira'~or~Code~contains~'amira')"
    )

    const serviceFilter = buildSelectItemsFilter({ onlyServiceItems: true })
    expect(serviceFilter).toBe('IsPurchasable~eq~true~and~IsService~eq~true')
  })

  it('searches suppliers with Arabic variants, items via SelectItems, and warehouse filters', async () => {
    const stub = createSearchStubFetch()
    const gw = new HttpErpGateway({
      baseUrl: 'http://mock-erp.local:800',
      username: 'admin',
      password: '1',
      fetchImpl: stub.fetchImpl
    })

    const suppliers = await gw.searchSuppliers({ text: 'اميرة' })
    expect(suppliers).toHaveLength(1)
    expect(suppliers[0]?.id).toBe(591)

    const items = await gw.searchItems({ text: 'اميرة' })
    expect(items).toHaveLength(1)
    expect(items[0]?.id).toBe(4611)
    expect(items[0]?.defaultUomName).toBe('UNIT')

    const byId = await gw.searchItems({ itemId: 4611 })
    expect(byId[0]?.isExpired).toBe(true)
    expect(byId[0]?.unitRetailPrice).toBe(250)

    const byWh = await gw.searchItems({ text: 'ECOMIN', warehouseId: 4 })
    expect(byWh[0]?.id).toBe(4392)
    expect(
      stub.seenUrls.some(
        (u) => u.startsWith('/Item/WarehouseItemApLookup') && u.includes('filter%5Bfilters%5D')
      )
    ).toBe(true)
  })
})
