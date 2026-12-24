# IHC Purchase Invoice MCP Server (`ihc-purchase-mcp`)

Stateless [Model Context Protocol (MCP)](https://modelcontextprotocol.io) stdio server inside the `ihc-mcp` monorepo connecting AI assistants (Antigravity, Claude Desktop, Claude Code, Cursor) directly to the IHC ERP to look up suppliers/items, validate totals, create/update/delete **Purchase Invoices**, and download official invoice & inventory receipt **PDFs** (`fr`, `ar`, `en`).

## Build & Local Link (`ihc-purchase-mcp` command)

From the monorepo root (`/home/drlacheheb/Developer/ihc-mcp`):

```bash
pnpm install
pnpm --filter ihc-purchase-mcp build
ln -sf "$(pwd)/apps/purchase-mcp/dist/index.js" ~/.local/bin/ihc-purchase-mcp
```

Add `ihc-purchase` to your Antigravity MCP config (`~/.gemini/config/mcp_config.json`):

```json
{
  "mcpServers": {
    "ihc-purchase": {
      "command": "ihc-purchase-mcp",
      "env": {
        "ERP_BASE_URL": "http://172.16.1.2:800",
        "ERP_USERNAME": "YOUR_ERP_USERNAME",
        "ERP_PASSWORD": "YOUR_ERP_PASSWORD",
        "ERP_DRY_RUN": "true"
      }
    }
  }
}
```

### Installing on a Coworker's Windows PC

Pack the standalone single-file bundle from `apps/purchase-mcp` (`npm pack`) and install globally on the coworker's machine (Node `>= 22`):

```powershell
npm install -g .\ihc-purchase-mcp-0.1.0.tgz
```

Then add the exact same `"command": "ihc-purchase-mcp"` entry to `%USERPROFILE%\.gemini\config\mcp_config.json`.

> **Start with `ERP_DRY_RUN="true"`**: live lookups and `ihc_preview_purchase_invoice` run normally while `ihc_create_purchase_invoice` validates and serializes the payload without posting a live invoice. Switch to `"false"` once verified.

### Interactive Debugging with MCP Inspector

```bash
ERP_BASE_URL=http://172.16.1.2:800 \
ERP_USERNAME=YOUR_USER \
ERP_PASSWORD=YOUR_PASS \
ERP_DRY_RUN=true \
  npx @modelcontextprotocol/inspector ihc-purchase-mcp
```

## MCP Surface

### Tools (10 namespaced `ihc_*` tools with `outputSchema` & `structuredContent`)

- **Live Lookups (Read-Only):** `ihc_check_connection`, `ihc_lookup_suppliers`, `ihc_lookup_items`, `ihc_lookup_reference_data`, `ihc_inspect_invoices`
- **Validation & Guarded Live Mutations:** `ihc_preview_purchase_invoice` (`readOnlyHint: true`), `ihc_create_purchase_invoice`, `ihc_update_purchase_invoice`, `ihc_delete_purchase_invoice` (`destructiveHint: true`)
- **PDF Downloads (`fr` / `ar` / `en`):** `ihc_download_invoice_pdf` (downloads `APInvoices` or linked `InventoryDocumentSpecific` PDF directly from ERP reporting and saves to disk after verifying `%PDF-` magic bytes)

### Resource

- `ihc://defaults` — Active ERP base URL, dry-run flag, and IHC default IDs (zero credentials).

### Prompt

- `add_purchase_invoice` — Guided workflow to resolve live ERP supplier/item IDs, preview exact totals and warnings, and create a Purchase Invoice only after explicit confirmation.
