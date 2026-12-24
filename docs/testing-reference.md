# Reference: Testing Craft in `ihc-mcp`

Testing standards applied across `packages/*` and `apps/*`, combining _Clean Craftsmanship_ (Robert C. Martin) and _Unit Testing Principles, Practices, and Patterns_ (Vladimir Khorikov).

## Standards Enforced

| Principle                                     | Concrete Practice in `ihc-mcp`                                                                                                                                                                                |
| :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Classical School & In-Memory Fakes**        | Domain logic uses pure output-based unit tests (`test/unit/domain.spec.ts`, `packages/erp-core/test/unit/core.spec.ts`). Use cases run state-based tests against `FakeErpGateway` in `test/mocks/`.           |
| **Single AAA & Factory Helpers**              | Each `it(...)` performs one Arrange, one Act, and focused assertions. Isolated factory helpers replace shared mutable setup.                                                                                  |
| **Parameterized Boundary Tests & Fixed Time** | Date parsing, shelf-life thresholds, and all 8 ERP tax/discount modes are verified with `it.each(...)` using deterministic dates (`todayIsoDate(referenceDate)`).                                             |
| **HTTP & Protocol Boundary Tests**            | `test/unit/http-gateway.spec.ts` exercises cookie login, redirects, and Zod response validation over stubbed `fetch`. `test/integration/mcp-protocol.spec.ts` exercises the real SDK via `InMemoryTransport`. |
| **Test Length & Hygiene**                     | `test-length.config.ts` enforces max 40 code lines for helpers and 60 for tests. `@vitest/eslint-plugin` rejects `.only`, `.skip`, duplicate titles, conditional `expect`, and assertion-free tests.          |

## Commands

```sh
pnpm test                  # Run all unit and integration suites
pnpm test:coverage         # Run tests with V8 coverage reports
pnpm --filter ihc-purchase-mcp test domain
```
