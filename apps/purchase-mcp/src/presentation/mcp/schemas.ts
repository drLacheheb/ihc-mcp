import { z } from 'zod'

export const referenceKindSchema = z.enum([
  'branches',
  'warehouses',
  'all_warehouses',
  'recipients',
  'departments',
  'currencies',
  'payment_terms',
  'integrations',
  'purchase_agents',
  'box_files',
  'invoice_type_defaults'
])

export const clinicDefaultsOutput = z.object({
  branchId: z.number().int(),
  invoiceTypeId: z.number().int(),
  currencyId: z.number().int(),
  currencyRate: z.number(),
  mainCurrencyRate: z.number(),
  paymentTermId: z.number().int(),
  integrationId: z.number().int(),
  purchaseAgentId: z.number().int(),
  departmentId: z.number().int(),
  recipientId: z.number().int(),
  warehouseId: z.number().int(),
  boxFile: z.number().int(),
  salesTaxAfterDiscount: z.boolean(),
  withholdTaxAfterDiscount: z.boolean(),
  cumulativeDiscount: z.boolean()
})

export const lookupOptionOutput = z.object({
  id: z.number().int(),
  name: z.string(),
  code: z.string().optional()
})

export const checkConnectionOutput = z.object({
  baseUrl: z.string(),
  credentialsConfigured: z.boolean(),
  username: z.string().nullable(),
  dryRun: z.boolean(),
  reachable: z.boolean(),
  authenticated: z.boolean(),
  loginPageStatus: z.number().int().nullable(),
  branches: z.array(lookupOptionOutput),
  error: z.string().nullable(),
  defaults: clinicDefaultsOutput
})

export const supplierOptionOutput = z.object({
  id: z.number().int(),
  name: z.string(),
  code: z.string(),
  organization: z.string()
})

export const lookupSuppliersOutput = z.object({
  count: z.number().int().nonnegative(),
  suppliers: z.array(supplierOptionOutput),
  contactDefaults: z.record(z.string(), z.unknown()).nullable().optional(),
  groupIntegration: z.record(z.string(), z.unknown()).nullable().optional()
})

export const itemOptionOutput = z.object({
  id: z.number().int(),
  code: z.string(),
  name: z.string(),
  description: z.string(),
  isExpired: z.boolean(),
  expiredPeriod: z.number().nullable(),
  expiredPeriodCategory: z.string().nullable(),
  defaultUomId: z.number().int().nullable(),
  defaultUomName: z.string(),
  uomGroupId: z.number().int().nullable(),
  isService: z.boolean(),
  unitRetailPrice: z.number().nullable()
})

export const uomOptionOutput = z.object({
  id: z.number().int(),
  name: z.string(),
  equivalent: z.number().nullable(),
  unitRetailPrice: z.number().nullable()
})

export const lookupItemsOutput = z.object({
  count: z.number().int().nonnegative(),
  items: z.array(itemOptionOutput),
  uoms: z.array(uomOptionOutput).optional(),
  checkedUomId: z.number().int().nullable().optional(),
  lastUnitPrice: z.number().nullable().optional()
})

export const lookupReferenceDataOutput = z.object({
  kind: referenceKindSchema,
  count: z.number().int().nonnegative(),
  items: z.array(lookupOptionOutput).optional(),
  defaults: z.record(z.string(), z.unknown()).nullable().optional()
})

export const inspectInvoicesOutput = z.object({
  mode: z.enum(['list', 'detail', 'duplicate_check']),
  masters: z.record(z.string(), z.unknown()).optional(),
  details: z.array(z.record(z.string(), z.unknown())).optional(),
  isUnique: z.boolean().optional(),
  message: z.string().optional()
})

export const invoiceTotalsOutput = z.object({
  lineCount: z.number().int().nonnegative(),
  totalInvoice: z.number(),
  totalCashDiscount: z.number(),
  totalSeasonalDiscount: z.number(),
  totalQuantityDiscount: z.number(),
  totalSpecialDiscount: z.number(),
  totalDiscounts: z.number(),
  totalSalesTax: z.number(),
  totalAddRatioTax: z.number(),
  totalWithholdTax: z.number(),
  invoiceNet: z.number(),
  invoiceTotalEquivalent: z.number(),
  invoiceNetEquivalent: z.number()
})
