# Reference: MCP Tool Design in `ihc-toy`

Design contract for every Model Context Protocol server in `apps/*`, aligned with the MCP Specification, Anthropic's tool design guidelines, and Clean Architecture.

## Core Rules

1. **Task-Shaped Tools Over Raw Endpoint Wrappers:** Consolidate natural workflows (such as `ihc_lookup_reference_data`, `ihc_inspect_invoices`, `ihc_preview_purchase_invoice`, `ihc_create_purchase_invoice`) so agents spend fewer tokens selecting tools and make fewer round trips.
2. **Use All Three MCP Primitives:**
   - **Tools (`ihc_*`):** Read-only lookups, stateless validation/preview, and confirmed live writes.
   - **Resources (`ihc://...`):** Read-only clinic context (for example `ihc://defaults`).
   - **Prompts:** Reusable operator workflows (such as `add_purchase_invoice`).
3. **Consistent Namespacing:** Prefix every tool with `ihc_` so multi-server clients never hit name collisions.
4. **Structured & Token-Efficient Outputs:** Declare explicit Zod v4 `inputSchema` and `outputSchema` on every tool, and return both `structuredContent` and a compact JSON `TextContent` block via `@ihc/mcp-kit`.
5. **Accurate Safety Annotations & Human Confirmation:**
   - Mark pure reads and stateless previews `readOnlyHint: true`, `idempotentHint: true`, `destructiveHint: false`.
   - Separate destructive actions (`ihc_delete_purchase_invoice`) into dedicated tools with `destructiveHint: true`.
   - Guard live ERP writes (`ihc_create_purchase_invoice`, `ihc_update_purchase_invoice`, `ihc_delete_purchase_invoice`) behind validation/posted checks, explicit `confirm: true`, and `ERP_DRY_RUN=true` support.
6. **Actionable Error Messages:** Throw `McpDomainError(code, message, nextStep)` so returned `isError: true` responses explain both _what failed_ and _which tool or config value fixes it_.
7. **Boundary Validation:** Parse untrusted ERP HTTP JSON responses through Zod schemas in `infrastructure/` before they reach `application/` use cases.
8. **Strict `stdio` Discipline:** Never write logs or diagnostics to `stdout`. All fatal diagnostics go to `stderr`.
