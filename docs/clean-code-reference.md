# Reference: Clean Code in `ihc-mcp`

Automated code-quality limits and review standards enforced across every workspace in `ihc-mcp`, grounded in Robert C. Martin's _Clean Code_.

## Automated Enforcement

| Principle                                     | Enforcement                                                                                                                                                                                                                                                                      |
| :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Small functions, files, and SRP classes**   | `eslint.config.ts`: `max-lines: 300`, `max-lines-per-function: 40` on all `src/**/*.ts`, `max-classes-per-file: 1`, `max-params: 3`, `max-depth: 3`, `complexity: 10`, `curly: all`, `no-else-return`, `no-nested-ternary`, `no-param-reassign`, `@typescript-eslint/no-shadow`. |
| **Strict TypeScript**                         | `typescript ~6.0.3` with `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noImplicitOverride`, `noImplicitReturns`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`.                      |
| **Zero warnings & zero ignored source files** | `pnpm typecheck` runs `tsc --noEmit` across every package and `eslint . --max-warnings=0`. Only `dist/`, `node_modules/`, and `coverage/` are ignored.                                                                                                                           |
| **No namespace imports or unsafe promises**   | Banned `ImportNamespaceSpecifier` (`import * as`), `eqeqeq: always`, `simple-import-sort`, `@typescript-eslint/consistent-type-imports`, `switch-exhaustiveness-check`, `no-deprecated`, and strict `no-misused-promises` (`checksVoidReturn: { attributes: false }`).           |
| **Consistent formatting**                     | `.prettierrc.json` (`semi: false`, `singleQuote: true`, `trailingComma: "none"`, `printWidth: 100`, `tabWidth: 2`) verified by `pnpm format:check`.                                                                                                                              |
| **Test code length & hygiene**                | `test-length.config.ts` caps helpers at 40 code lines and `it`/`test` blocks at 60 code lines. `@vitest/eslint-plugin` rejects focused, skipped, duplicate, conditional, and assertion-free tests.                                                                               |
| **Stdio & credential safety**                 | Never write to `stdout` (`console.log` is banned; runtime errors use `console.error`). Never hardcode credentials or commit `.env` files.                                                                                                                                        |

## Code Review Checklist

- Use clear domain names consistently (`PurchaseInvoice`, `PurchaseInvoiceLine`, `ErpSupplierOption`).
- Split functions that take boolean behavior flags into two intention-revealing functions.
- Extract duplicated parsing, validation, or ERP protocol logic into `domain/` or `@ihc/erp-core`.
- Keep comments rare and explain _why_, never _what_.
