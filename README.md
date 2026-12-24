# IHC MCP Suite (`ihc-mcp`)

Multi-app **pnpm workspace monorepo** of stateless [Model Context Protocol (MCP)](https://modelcontextprotocol.io) stdio servers for **IHC** ERP workflows, built around **Clean Architecture**, **Clean Code**, and **MCP Tool Design**.

## Workspace Layout

```text
ihc-mcp/
├── apps/
│   └── purchase-mcp/         # Purchase Invoices MCP (ihc-purchase-mcp)
│       ├── src/
│       │   ├── domain/       # Pure business rules (zero I/O, zero SDK)
│       │   ├── application/  # Ports + task-shaped use cases
│       │   ├── infrastructure/ # Authenticated HTTP ERP gateway + Zod mappers
│       │   ├── presentation/ # Humble MCP SDK registration + Zod schemas
│       │   ├── container.ts  # DI wiring
│       │   └── index.ts      # Stdio entrypoint
│       ├── build.ts          # Single-file esbuild bundle -> dist/index.js
│       └── test/             # Unit, HTTP gateway, and InMemoryTransport tests
├── packages/
│   ├── erp-core/             # @ihc/erp-core — shared dates, errors, nested form serializer,
│   │                         #   ErpHttpSession (cookie auth + auto-relogin), env config
│   └── mcp-kit/              # @ihc/mcp-kit — structuredToolResult, executeTool,
│                             #   safety annotations, userPromptResult, esbuild bundler
├── docs/                     # Engineering references (Clean Architecture, Clean Code, MCP, Testing, Git)
├── scripts/release/          # Multi-app GitHub Release + local .tgz pack automation
├── .github/workflows/        # CI verification + GitHub Release asset publisher
├── eslint.config.ts          # Enforces Clean Code + Clean Architecture boundaries across all apps/*
├── test-length.config.ts     # Enforces 40-line helper / 60-line test limits
├── pnpm-workspace.yaml
└── package.json
```

## Quick Start

```bash
cd /home/drlacheheb/Developer/ihc-mcp
pnpm install
pnpm check
```

Link the Purchase Invoice MCP onto your `$PATH`:

```bash
pnpm build:purchase
ln -sf "$(pwd)/apps/purchase-mcp/dist/index.js" ~/.local/bin/ihc-purchase-mcp
```

See [apps/purchase-mcp/README.md](apps/purchase-mcp/README.md) for the full Antigravity `mcp_config.json` setup (Linux/macOS & Windows), dry-run verification, and tool reference.

## Workspace Commands

| Command                             | Purpose                                                                    |
| :---------------------------------- | :------------------------------------------------------------------------- |
| `pnpm format` / `pnpm format:check` | Format or verify Prettier style across the monorepo                        |
| `pnpm typecheck`                    | Run `tsc --noEmit` in every package/app + root ESLint (`--max-warnings=0`) |
| `pnpm lint`                         | Run ESLint with Clean Code and Clean Architecture boundary enforcement     |
| `pnpm test`                         | Run Vitest suites across all `packages/*` and `apps/*` + release tests     |
| `pnpm test:automation`              | Run `node:test` suites for `scripts/release/`                              |
| `pnpm test:coverage`                | Run Vitest suites with V8 code coverage reports                            |
| `pnpm build`                        | Build standalone single-file `dist/index.js` bundles for every app         |
| `pnpm release:pack`                 | Build and pack `release/<app>.tgz` + `.sha256` locally for every app       |
| `pnpm check`                        | Full verification gate (`format:check`, `typecheck`, `test`, `build`)      |

## Adding a New IHC MCP App (e.g. `apps/inventory-mcp` or `apps/hr-mcp`)

1. Create `apps/<name>-mcp/` with `package.json` depending on `"@ihc/erp-core": "workspace:*"` and `"@ihc/mcp-kit": "workspace:*"`.
2. Reuse `@ihc/erp-core` in `src/domain/` (pure dates, `McpDomainError`, nested form serialization), `@ihc/erp-core/http` (`ErpHttpSession`) and `@ihc/erp-core/config` in `src/infrastructure/`, and `@ihc/mcp-kit` (`executeTool`, annotations, `userPromptResult`) in `src/presentation/mcp/`.
3. Add a 3-line `build.ts` calling `buildMcpBundle({ appRoot: import.meta.dirname })` from `@ihc/mcp-kit/build`.
4. Root `pnpm check` automatically enforces strict TypeScript, Clean Architecture import boundaries, Clean Code complexity/length limits, Vitest tests, and bundling for your new app.
