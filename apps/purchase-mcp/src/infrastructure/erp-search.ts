import { asArray, asObjectOrNull, type ErpHttpSession } from '@ihc/erp-core/http'
import { z } from 'zod'

import type { ErpItemOption, ErpSupplierOption, SearchItemsQuery } from '../application'
import { McpDomainError } from '../domain'
import { mapItemOption, mapSupplierOption } from './purchase-mappers'

const ITEM_SEARCH_PAGE_SIZE = 25
const SUPPLIER_SEARCH_LIMIT = 50
const ARABIC_CHAR_RE = /[\u0600-\u06FF]/

const flexStr = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((v) => {
    if (typeof v === 'string') {
      return v
    }
    return typeof v === 'number' ? String(v) : ''
  })

const flexNum = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v) => {
    if (typeof v === 'number' && Number.isFinite(v)) {
      return v
    }
    if (typeof v === 'string' && v.trim().length > 0) {
      const parsed = Number(v)
      return Number.isFinite(parsed) ? parsed : null
    }
    return null
  })

const uomRefSchema = z.object({ Id: flexNum, Name: flexStr }).nullable().optional()

const selectItemRowSchema = z
  .object({
    Id: flexNum,
    Code: flexStr,
    NameA: flexStr,
    NameL: flexStr,
    Description: flexStr,
    DefaultUomId: flexNum,
    DefaultUom: uomRefSchema,
    PurchaseUomId: flexNum,
    PurchaseUom: uomRefSchema,
    UomGroupId: flexNum,
    ExpierdPeriod: flexNum,
    ExpierdPeriodCategory: z.string().nullable().optional(),
    IsExpired: z.boolean().optional(),
    IsService: z.boolean().optional()
  })
  .loose()

export function buildArabicSearchVariants(raw: string): string[] {
  const base = raw.trim()
  if (base.length === 0 || !ARABIC_CHAR_RE.test(base)) {
    return base.length > 0 ? [base] : []
  }
  const variants = new Set<string>([base])
  const plainAlef = base.replace(/[أإآ]/g, 'ا')
  variants.add(plainAlef)
  const addTaMarbutaToggle = (text: string): void => {
    if (text.includes('ة')) {
      variants.add(text.replace(/ة/g, 'ه'))
    }
    if (text.includes('ه')) {
      variants.add(text.replace(/ه/g, 'ة'))
    }
  }
  addTaMarbutaToggle(base)
  addTaMarbutaToggle(plainAlef)
  if (plainAlef.startsWith('ا')) {
    const withHamza = `أ${plainAlef.slice(1)}`
    variants.add(withHamza)
    addTaMarbutaToggle(withHamza)
  }
  return [...variants].slice(0, 4)
}

function sanitizeKendoValue(text: string): string {
  return text.replace(/['~]/g, '').trim()
}

export function buildSelectItemsFilter(query: SearchItemsQuery): string {
  const clauses: string[] = ['IsPurchasable~eq~true']
  if (query.onlyServiceItems && !query.onlyInventoryItems) {
    clauses.push('IsService~eq~true')
  } else if (query.onlyInventoryItems && !query.onlyServiceItems) {
    clauses.push('IsService~neq~true')
  }
  const clean = sanitizeKendoValue(query.text ?? '')
  if (clean.length > 0) {
    const variants = buildArabicSearchVariants(clean)
    const orParts = variants.flatMap((v) => [
      `NameL~contains~'${v}'`,
      `NameA~contains~'${v}'`,
      `Code~contains~'${v}'`
    ])
    clauses.push(`(${orParts.join('~or~')})`)
  }
  return clauses.join('~and~')
}

type SelectItemRow = z.infer<typeof selectItemRowSchema>

function resolveSelectItemUom(row: SelectItemRow): {
  readonly id: number | null
  readonly name: string
} {
  if (row.PurchaseUomId !== null && row.PurchaseUomId > 0) {
    return { id: row.PurchaseUomId, name: row.PurchaseUom?.Name ?? '' }
  }
  return { id: row.DefaultUomId, name: row.DefaultUom?.Name ?? '' }
}

function mapSelectItemRow(raw: unknown): ErpItemOption {
  const parsed = selectItemRowSchema.safeParse(raw)
  if (!parsed.success) {
    throw new McpDomainError(
      'PROTOCOL',
      `Unexpected ERP response shape for SelectItems row: ${parsed.error.issues[0]?.message ?? 'invalid payload'}.`,
      'Verify ERP_BASE_URL and ERP endpoint compatibility.'
    )
  }
  const row = parsed.data
  const uom = resolveSelectItemUom(row)
  const hasExpiryPeriod = row.ExpierdPeriod !== null && row.ExpierdPeriod > 0
  return {
    id: row.Id ?? 0,
    code: row.Code,
    name: row.NameL || row.NameA,
    description: row.Description,
    isExpired: row.IsExpired === true || hasExpiryPeriod,
    expiredPeriod: row.ExpierdPeriod,
    expiredPeriodCategory: row.ExpierdPeriodCategory ?? null,
    defaultUomId: uom.id,
    defaultUomName: uom.name,
    uomGroupId: row.UomGroupId,
    isService: row.IsService === true,
    unitRetailPrice: null
  }
}

export async function searchErpSuppliers(
  session: ErpHttpSession,
  query: { readonly text?: string | undefined; readonly contactId?: number | undefined }
): Promise<ErpSupplierOption[]> {
  if (query.contactId !== undefined) {
    const raw = await session.requestJson({
      method: 'GET',
      path: '/Contact/ContactsSupplierAll',
      params: { text: '', cId: query.contactId },
      context: 'Contact/ContactsSupplierAll'
    })
    return asArray(raw).map(mapSupplierOption)
  }
  const variants = buildArabicSearchVariants(query.text ?? '')
  const queries = variants.length > 0 ? variants : ['']
  const seen = new Map<number, ErpSupplierOption>()
  for (const term of queries) {
    const raw = await session.requestJson({
      method: 'GET',
      path: '/Contact/ContactsSupplierAll',
      params: { text: term },
      context: 'Contact/ContactsSupplierAll'
    })
    for (const supplier of asArray(raw).map(mapSupplierOption)) {
      if (!seen.has(supplier.id)) {
        seen.set(supplier.id, supplier)
      }
      if (seen.size >= SUPPLIER_SEARCH_LIMIT) {
        return [...seen.values()]
      }
    }
  }
  return [...seen.values()]
}

async function searchWarehouseItems(
  session: ErpHttpSession,
  query: SearchItemsQuery
): Promise<ErpItemOption[]> {
  const text = query.text ?? ''
  const raw = await session.requestJson({
    method: 'GET',
    path: '/Item/WarehouseItemApLookup',
    params: {
      text,
      'filter[filters][0][value]': text,
      warehouseId: query.warehouseId,
      cId: query.itemId
    },
    context: 'Item/WarehouseItemApLookup'
  })
  return asArray(raw).map(mapItemOption)
}

async function lookupItemById(
  session: ErpHttpSession,
  query: SearchItemsQuery
): Promise<ErpItemOption[]> {
  const raw = await session.requestJson({
    method: 'GET',
    path: '/Item/ApItemLookup',
    params: {
      text: '',
      cId: query.itemId,
      isServiceItem: query.onlyServiceItems ? 'true' : undefined,
      isInventoryItem: query.onlyInventoryItems ? 'true' : undefined
    },
    context: 'Item/ApItemLookup'
  })
  return asArray(raw).map(mapItemOption)
}

export async function searchErpItems(
  session: ErpHttpSession,
  query: SearchItemsQuery
): Promise<ErpItemOption[]> {
  if (query.warehouseId !== undefined) {
    return searchWarehouseItems(session, query)
  }
  if (query.itemId !== undefined) {
    return lookupItemById(session, query)
  }
  const raw = await session.requestJson({
    method: 'GET',
    path: '/Item/SelectItems',
    params: { page: 1, pageSize: ITEM_SEARCH_PAGE_SIZE, filter: buildSelectItemsFilter(query) },
    context: 'Item/SelectItems'
  })
  const obj = asObjectOrNull(raw)
  const rows = obj ? asArray(obj.Data) : asArray(raw)
  return rows.map(mapSelectItemRow)
}
