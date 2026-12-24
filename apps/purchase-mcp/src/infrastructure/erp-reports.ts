import {
  asArray,
  asNum,
  asObjectOrNull,
  type ErpHttpSession,
  fetchFastReportPdf
} from '@ihc/erp-core/http'

import type { InvoicePdfDocumentType, ReportLanguage } from '../domain'

function extractFirstRow(raw: unknown): Record<string, unknown> | null {
  const obj = asObjectOrNull(raw)
  const list = obj ? asArray(obj.MiniMasters ?? obj.Results ?? obj.Data ?? obj.rows) : asArray(raw)
  return asObjectOrNull(list[0])
}

export async function lookupLinkedInventoryReceiptId(
  session: ErpHttpSession,
  invoiceTransactionId: number
): Promise<number | null> {
  const masterRaw = await session.requestJson({
    method: 'GET',
    path: '/TbApInvoice/MastersQuery',
    params: { transactionId: invoiceTransactionId },
    context: 'TbApInvoice/MastersQuery'
  })
  const master = extractFirstRow(masterRaw)
  if (!master) {
    return null
  }
  const docNum = asNum(master.InvDocNum ?? master.InventoryDocNumber)
  const boxFile = asNum(master.InvBF ?? master.InventoryBoxFile)
  if (!docNum || !boxFile) {
    return null
  }
  const invRaw = await session.requestJson({
    method: 'GET',
    path: '/InventoryDailyTransactionsList/QueryMasters',
    params: {
      DocumentNumberFromFilter: docNum,
      DocumentNumberToFilter: docNum,
      BoxFileFilter: boxFile
    },
    context: 'InventoryDailyTransactionsList/QueryMasters'
  })
  const invRow = extractFirstRow(invRaw)
  return invRow ? asNum(invRow.Id ?? invRow.id) : null
}

export function downloadErpReportPdf(
  session: ErpHttpSession,
  input: {
    readonly documentType: InvoicePdfDocumentType
    readonly recordId: number
    readonly language: ReportLanguage
  }
): Promise<Uint8Array> {
  const wrappedId = `,${String(input.recordId)},`
  if (input.documentType === 'inventory_receipt') {
    return fetchFastReportPdf(session, {
      key: 'InventoryDocumentSpecific',
      params: { TransID: wrappedId },
      language: input.language
    })
  }
  return fetchFastReportPdf(session, {
    key: 'APInvoices',
    params: { TransId: wrappedId },
    language: input.language
  })
}
