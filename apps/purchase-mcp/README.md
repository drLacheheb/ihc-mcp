# IHC Purchase Invoice MCP Server (`ihc-purchase-mcp`)

Stateless [Model Context Protocol (MCP)](https://modelcontextprotocol.io) stdio server inside the `ihc-toy` monorepo connecting AI assistants (Antigravity, Claude Desktop, Claude Code, Cursor) directly to the IHC ERP to look up suppliers/items, validate totals, create/update/delete **Purchase Invoices**, and download official invoice & inventory receipt **PDFs** (`fr`, `ar`, `en`).

## Install & Update (GitHub Releases — Recommended)

Every stable GitHub Release (`vMAJOR.MINOR.PATCH`) automatically attaches a standalone, zero-dependency `ihc-purchase-mcp.tgz` bundle and its `ihc-purchase-mcp.tgz.sha256` checksum.

Requires **Node.js `>= 22`** on Linux, macOS, or Windows. Install once (and re-run the same command to update):

```bash
npm install -g https://github.com/drLacheheb/ihc-toy/releases/latest/download/ihc-purchase-mcp.tgz
```

Then add `ihc-purchase` to your AI client's MCP config (`~/.gemini/config/mcp_config.json` on Linux/macOS, `%USERPROFILE%\.gemini\config\mcp_config.json` on Windows, `claude_desktop_config.json`, or `.cursor/mcp.json`):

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

> **Start with `ERP_DRY_RUN="true"`**: live lookups, PDF downloads, and `ihc_preview_purchase_invoice` run normally while create/update/delete tools verify payloads without modifying live ERP. Switch to `"false"` once verified.

## Local Offline Pack & Dev Link

Pack `release/ihc-purchase-mcp.tgz` + `.sha256` locally from the monorepo root (useful for offline LAN installs):

```bash
pnpm release:pack
npm install -g ./release/ihc-purchase-mcp.tgz
```

Or symlink your local dev bundle directly onto `$PATH`:

```bash
pnpm --filter ihc-purchase-mcp build
ln -sf "$(pwd)/apps/purchase-mcp/dist/index.js" ~/.local/bin/ihc-purchase-mcp
```

### Interactive Debugging with MCP Inspector

```bash
ERP_BASE_URL=http://172.16.1.2:800 \
ERP_USERNAME=YOUR_USER \
ERP_PASSWORD=YOUR_PASS \
ERP_DRY_RUN=true \
  npx @modelcontextprotocol/inspector ihc-purchase-mcp
```

## Cutting a Release

`.github/workflows/publish-mcp.yml` runs on every published stable GitHub Release (`vMAJOR.MINOR.PATCH`). It verifies `pnpm check`, stamps the release version, packs every MCP app in `apps/*` into `<app>.tgz` + `<app>.tgz.sha256`, and attaches them to the release using `GITHUB_TOKEN` (no npm account or secrets required):

```bash
git tag v0.1.0
git push origin main v0.1.0
gh release create v0.1.0 --title "v0.1.0" --generate-notes
```

## MCP Surface

### Tools (10 namespaced `ihc_*` tools with `outputSchema` & `structuredContent`)

- **Live Lookups (Read-Only):** `ihc_check_connection`, `ihc_lookup_suppliers`, `ihc_lookup_items`, `ihc_lookup_reference_data`, `ihc_inspect_invoices`
- **Validation & Guarded Live Mutations:** `ihc_preview_purchase_invoice` (`readOnlyHint: true`), `ihc_create_purchase_invoice`, `ihc_update_purchase_invoice`, `ihc_delete_purchase_invoice` (`destructiveHint: true`)
- **PDF Downloads (`fr` / `ar` / `en`):** `ihc_download_invoice_pdf` (downloads `APInvoices` or linked `InventoryDocumentSpecific` PDF directly from ERP reporting and saves to disk after verifying `%PDF-` magic bytes)

### Resource

- `ihc://defaults` — Active ERP base URL, dry-run flag, and IHC default IDs (zero credentials).

### Prompt

- `add_purchase_invoice` — Guided workflow to resolve live ERP supplier/item IDs, preview exact totals and warnings, create a Purchase Invoice only after explicit confirmation, and optionally download its PDFs.
