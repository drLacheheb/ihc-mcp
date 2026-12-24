# Reference: Clean Architecture in `ihc-mcp`

Concrete architectural rules applied across every MCP server app and shared package in `ihc-mcp`, following Robert C. Martin's _Clean Architecture_.

## Core Principles

1. **The Dependency Rule:** Source code dependencies point strictly inward toward business policy (`domain/` -> `application/` <- `infrastructure/` & `presentation/`).
2. **Screaming Architecture:** Each app in `apps/*` represents one clinic ERP domain workflow (`apps/purchase-mcp`, future `apps/inventory-mcp`, `apps/hr-mcp`, etc.).
3. **Humble Objects & Ports:** MCP SDK registration (`presentation/mcp/`) and HTTP ERP adapters (`infrastructure/`) stay thin behind explicit interfaces in `application/ports/`.
4. **The Main Component:** Concrete dependency wiring lives exclusively in `src/container.ts` and `src/index.ts`.
5. **Shared Packages With Clean Boundaries:**
   - `@ihc/erp-core` (`.` export): pure dates, error types, and nested form serialization with zero Node I/O.
   - `@ihc/erp-core/http` & `@ihc/erp-core/config`: authenticated ERP HTTP session and environment helpers (infrastructure-only).
   - `@ihc/mcp-kit`: MCP response helpers, safety annotations, and `esbuild` single-file bundler.

## Automated Enforcement (`eslint.config.ts`)

| Layer / Boundary                                            | Blocked Imports                                                                                                                                      |
| :---------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/*/src/domain/**/*.ts`                                 | `application/`, `infrastructure/`, `presentation/`, `container`, `@modelcontextprotocol/*`, `@ihc/mcp-kit*`, `@ihc/erp-core/{http,config}`, Node I/O |
| `apps/*/src/application/**/*.ts`                            | `infrastructure/`, `presentation/`, `container`, `@modelcontextprotocol/*`, `@ihc/mcp-kit*`, `@ihc/erp-core/{http,config}`, Node I/O                 |
| `apps/*/src/presentation/**/*.ts`                           | `infrastructure/`, `container`, `@ihc/erp-core/{http,config}`, `node:fs*`, `node:sqlite`, `node:crypto`                                              |
| `packages/erp-core/src/{dates,errors,nested-form,index}.ts` | `./http*`, `./config`, `node:fs*`, `node:path`, `node:os`, `node:crypto`, `node:sqlite`                                                              |
