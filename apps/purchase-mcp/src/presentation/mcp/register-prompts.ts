import { userPromptResult } from '@ihc/mcp-kit'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

export function registerIhcPrompts(server: McpServer): void {
  server.registerPrompt(
    'add_purchase_invoice',
    {
      title: 'Add ERP Purchase Invoice',
      description:
        'Guided workflow to resolve live ERP supplier and item IDs, preview exact totals and warnings, and create a Purchase Invoice only after explicit approval.',
      argsSchema: {
        sourceDescription: z
          .string()
          .trim()
          .optional()
          .describe('Optional note about the invoice input (message, photo, PDF, or table)')
      }
    },
    ({ sourceDescription }) =>
      userPromptResult([
        `Add a Purchase Invoice into the clinic ERP from ${sourceDescription ?? 'the provided invoice details'}.`,
        'Follow these steps:',
        '1. Extract supplier name, supplier invoice number, invoice date, due date, PO number (if any), and every line item (code/name, quantity, unit price, discount %, VAT/TVA %, expiry date, batch/lot).',
        '2. Call ihc_lookup_suppliers (with includeDefaults=true) to resolve the exact ERP supplierId.',
        '3. Call ihc_lookup_items (with includeUomsAndPrice=true for matched items) to resolve exact itemId, uomId, expiry rules, and last purchase price. Ask me if any item is ambiguous.',
        '4. Call ihc_preview_purchase_invoice and show me a clean markdown table of header, lines, subtotal, discounts, VAT, net total, and warnings.',
        '5. STOP and wait for my explicit confirmation before calling ihc_create_purchase_invoice with confirm=true.',
        '6. Once saved, offer to download the Purchase Invoice PDF and/or Inventory Receipt PDF via ihc_download_invoice_pdf (fr, ar, or en).'
      ])
  )
}
