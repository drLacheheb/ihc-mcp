import {
  type BaseErpConfig,
  envBool,
  envFloat,
  envInt,
  readBaseErpConfig
} from '@ihc/erp-core/config'

import { type ClinicDefaults, DEFAULT_CLINIC_IDS } from '../domain'

export interface RuntimeConfig extends BaseErpConfig {
  readonly defaults: ClinicDefaults
}

function readDefaults(env: NodeJS.ProcessEnv): ClinicDefaults {
  const d = DEFAULT_CLINIC_IDS
  return {
    branchId: envInt(env, 'ERP_DEFAULT_BRANCH_ID', d.branchId),
    invoiceTypeId: envInt(env, 'ERP_DEFAULT_INVOICE_TYPE_ID', d.invoiceTypeId),
    currencyId: envInt(env, 'ERP_DEFAULT_CURRENCY_ID', d.currencyId),
    currencyRate: envFloat(env, 'ERP_DEFAULT_CURRENCY_RATE', d.currencyRate),
    mainCurrencyRate: envFloat(env, 'ERP_DEFAULT_MAIN_CURRENCY_RATE', d.mainCurrencyRate),
    paymentTermId: envInt(env, 'ERP_DEFAULT_PAYMENT_TERM_ID', d.paymentTermId),
    integrationId: envInt(env, 'ERP_DEFAULT_INTEGRATION_ID', d.integrationId),
    purchaseAgentId: envInt(env, 'ERP_DEFAULT_PURCHASE_AGENT_ID', d.purchaseAgentId),
    departmentId: envInt(env, 'ERP_DEFAULT_DEPARTMENT_ID', d.departmentId),
    recipientId: envInt(env, 'ERP_DEFAULT_RECIPIENT_ID', d.recipientId),
    warehouseId: envInt(env, 'ERP_DEFAULT_WAREHOUSE_ID', d.warehouseId),
    boxFile: envInt(env, 'ERP_DEFAULT_BOX_FILE', d.boxFile),
    salesTaxAfterDiscount: envBool(
      env,
      'ERP_DEFAULT_SALES_TAX_AFTER_DISCOUNT',
      d.salesTaxAfterDiscount
    ),
    withholdTaxAfterDiscount: envBool(
      env,
      'ERP_DEFAULT_WITHHOLD_TAX_AFTER_DISCOUNT',
      d.withholdTaxAfterDiscount
    ),
    cumulativeDiscount: envBool(env, 'ERP_DEFAULT_CUMULATIVE_DISCOUNT', d.cumulativeDiscount)
  }
}

export function readRuntimeConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  return {
    ...readBaseErpConfig(env),
    defaults: readDefaults(env)
  }
}
