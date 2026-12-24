import { z } from 'zod'

import type {
  ErpDeleteResult,
  ErpInventoryDocResult,
  ErpItemOption,
  ErpLookupOption,
  ErpRedundancyResult,
  ErpSubmitResult,
  ErpSupplierOption,
  ErpUomOption,
  ReferenceDataKind
} from '../application'
import { McpDomainError } from '../domain'

export interface ReferenceEndpointInput {
  readonly kind: ReferenceDataKind
  readonly query?: string | undefined
  readonly branchId: number
  readonly departmentId?: number | undefined
  readonly invoiceTypeId?: number | undefined
}

export interface ReferenceEndpointSpec {
  readonly path: string
  readonly params: Record<string, string | number | undefined>
}

const REFERENCE_BUILDERS: Record<
  ReferenceDataKind,
  (i: ReferenceEndpointInput) => ReferenceEndpointSpec
> = {
  branches: (i) => ({ path: '/Lookup2/BranchesList', params: { text: i.query ?? '' } }),
  warehouses: (i) => ({
    path: '/InvSetupWarehouse/UserWarehouses',
    params: { text: i.query ?? '', branchId: i.branchId }
  }),
  all_warehouses: (i) => ({
    path: '/Lookup2/GetWarehouses',
    params: { 'filter[filters][0][value]': i.branchId }
  }),
  recipients: (i) =>
    (i.query ?? '').length > 0 || (i.departmentId ?? 0) > 0
      ? {
          path: '/InvSetupTransRecip/ApRecipient',
          params: { 'filter[filters][0][value]': i.query ?? '', DepartmentId: i.departmentId ?? 0 }
        }
      : { path: '/InvSetupTransRecip/LookupApRecipient', params: {} },
  departments: (i) => ({ path: '/Lookup2/DepartmentsList', params: { text: i.query ?? '' } }),
  currencies: (i) => ({
    path: '/Lookup2/CurrenciesList',
    params: { text: i.query ?? '', 'filter[filters][0][value]': i.branchId }
  }),
  payment_terms: (i) => ({ path: '/Lookup2/TermsOfPaymentList', params: { text: i.query ?? '' } }),
  integrations: (i) => ({
    path: '/Lookup2/ApIntegrationList',
    params: { text: i.query ?? '', 'filter[filters][0][value]': i.branchId }
  }),
  purchase_agents: (i) => ({
    path: '/Lookup2/ContactsPurchaseAgent',
    params: { text: i.query ?? '' }
  }),
  box_files: (i) => ({
    path: '/DocumentSerial/LookupPurchaseDocumentSerial',
    params: { text: i.query ?? '', branchId: i.branchId }
  }),
  invoice_type_defaults: (i) => ({
    path: '/ApInvoiceTypeDefault/GetInvoiceTypeDefaults',
    params: { branchId: i.branchId, invoiceType: i.invoiceTypeId ?? 1, isAp: 'true' }
  })
}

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

const rawLookupSchema = z
  .object({
    Id: flexNum,
    id: flexNum,
    Name: flexStr,
    name: flexStr,
    Code: flexStr,
    code: flexStr
  })
  .loose()

const rawSupplierSchema = z
  .object({
    Id: flexNum,
    Name: flexStr,
    Code: flexStr,
    Organization: flexStr
  })
  .loose()

const rawItemSchema = z
  .object({
    Id: flexNum,
    Code: flexStr,
    Name: flexStr,
    Description: flexStr,
    IsExpired: z.boolean().optional(),
    ExpierdPeriod: flexNum,
    ExpierdPeriodCategory: z.string().nullable().optional(),
    DefaultUomId: flexNum,
    DefaultUom: flexStr,
    UomGroupId: flexNum,
    IsService: z.boolean().optional(),
    UnitRetailPrice: flexNum
  })
  .loose()

const rawUomSchema = z
  .object({
    Id: flexNum,
    Name: flexStr,
    Equivalent: flexNum,
    UnitRetailPrice: flexNum
  })
  .loose()

const rawRedundancySchema = z
  .object({
    status: z.boolean().optional(),
    message: z.string().nullable().optional()
  })
  .loose()

const rawSubmitSchema = z
  .object({
    status: z.boolean().optional(),
    transId: flexNum,
    message: z.string().nullable().optional(),
    haveRight: z.boolean().optional()
  })
  .loose()

function parseWithSchema<T>(schema: z.ZodType<T>, raw: unknown, context: string): T {
  const result = schema.safeParse(raw)
  if (!result.success) {
    throw new McpDomainError(
      'PROTOCOL',
      `Unexpected ERP response shape for ${context}: ${result.error.issues[0]?.message ?? 'invalid payload'}.`,
      'Verify ERP_BASE_URL and ERP endpoint compatibility.'
    )
  }
  return result.data
}

export function buildReferenceEndpoint(input: ReferenceEndpointInput): ReferenceEndpointSpec {
  return REFERENCE_BUILDERS[input.kind](input)
}

export function mapLookupOption(raw: unknown): ErpLookupOption {
  const row = parseWithSchema(rawLookupSchema, raw, 'lookup option')
  const code = row.Code || row.code
  return {
    id: row.Id ?? row.id ?? 0,
    name: row.Name || row.name,
    ...(code.length > 0 ? { code } : {})
  }
}

export function mapSupplierOption(raw: unknown): ErpSupplierOption {
  const row = parseWithSchema(rawSupplierSchema, raw, 'supplier option')
  return { id: row.Id ?? 0, name: row.Name, code: row.Code, organization: row.Organization }
}

export function mapItemOption(raw: unknown): ErpItemOption {
  const row = parseWithSchema(rawItemSchema, raw, 'item option')
  return {
    id: row.Id ?? 0,
    code: row.Code,
    name: row.Name,
    description: row.Description,
    isExpired: row.IsExpired === true,
    expiredPeriod: row.ExpierdPeriod,
    expiredPeriodCategory: row.ExpierdPeriodCategory ?? null,
    defaultUomId: row.DefaultUomId,
    defaultUomName: row.DefaultUom,
    uomGroupId: row.UomGroupId,
    isService: row.IsService === true,
    unitRetailPrice: row.UnitRetailPrice
  }
}

export function mapUomOption(raw: unknown): ErpUomOption {
  const row = parseWithSchema(rawUomSchema, raw, 'UOM option')
  return {
    id: row.Id ?? 0,
    name: row.Name,
    equivalent: row.Equivalent,
    unitRetailPrice: row.UnitRetailPrice
  }
}

export function mapRedundancyResponse(raw: unknown): ErpRedundancyResult {
  const parsed = rawRedundancySchema.safeParse(raw)
  if (!parsed.success) {
    return { isUnique: false, message: 'Unexpected redundancy check response from ERP.' }
  }
  return { isUnique: parsed.data.status === true, message: parsed.data.message ?? '' }
}

export function mapSubmitResponse(raw: unknown): ErpSubmitResult {
  const parsed = rawSubmitSchema.safeParse(raw)
  if (!parsed.success) {
    return {
      status: false,
      transId: null,
      message: 'Unexpected empty ERP response.',
      haveRight: false
    }
  }
  return {
    status: parsed.data.status === true,
    transId: parsed.data.transId,
    message: parsed.data.message ?? '',
    haveRight: parsed.data.haveRight === true
  }
}

const rawDeleteSchema = z
  .object({
    status: z.boolean().optional(),
    message: z.string().nullable().optional(),
    doneMessage: z.string().nullable().optional()
  })
  .loose()

export function mapInventoryDocResponse(raw: unknown): ErpInventoryDocResult {
  const parsed = rawRedundancySchema.safeParse(raw)
  if (!parsed.success) {
    return { status: false, message: 'Unexpected response creating inventory document.' }
  }
  return { status: parsed.data.status === true, message: parsed.data.message ?? '' }
}

export function mapDeleteResponse(raw: unknown): ErpDeleteResult {
  const parsed = rawDeleteSchema.safeParse(raw)
  if (!parsed.success) {
    return { status: false, message: 'Unexpected response deleting purchase invoice.' }
  }
  const ok = parsed.data.status === true
  const msg = parsed.data.message ?? parsed.data.doneMessage
  if (msg && msg.trim().length > 0) {
    return { status: ok, message: msg }
  }
  return { status: ok, message: ok ? 'Purchase invoice deleted successfully.' : '' }
}
