import js from '@eslint/js'
import vitest from '@vitest/eslint-plugin'
import { defineConfig, globalIgnores } from 'eslint/config'
import simpleImportSort from 'eslint-plugin-simple-import-sort'
import tseslint from 'typescript-eslint'

import { testLength } from './test-length.config.ts'

const typeCheckedConfigs = [
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked
].map((config) => ({
  ...config,
  files: ['**/*.ts'],
  ignores: ['**/*.config.*', '**/*.d.ts']
}))

export default defineConfig(
  globalIgnores(['**/dist/**', '**/node_modules/**', '**/coverage/**', 'release/**']),
  js.configs.recommended,
  ...typeCheckedConfigs,
  {
    files: ['**/*.ts', '**/*.js', '**/*.mjs'],
    plugins: { 'simple-import-sort': simpleImportSort },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportNamespaceSpecifier',
          message: 'Namespace imports (import * as) are banned. Use explicit named imports instead.'
        }
      ],
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error'
    }
  },
  {
    files: ['**/*.ts'],
    ignores: ['**/*.config.*', '**/*.d.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-deprecated': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' }
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } }
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_'
        }
      ]
    }
  },
  {
    files: ['apps/**/*.ts', 'packages/**/*.ts', 'scripts/release/**/*.ts'],
    ignores: ['**/*.config.*', '**/*.d.ts'],
    rules: {
      complexity: ['error', 10],
      curly: ['error', 'all'],
      'max-classes-per-file': ['error', 1],
      'max-depth': ['error', 3],
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-params': ['error', 3],
      'no-console': ['error', { allow: ['info', 'warn', 'error'] }],
      'no-else-return': 'error',
      'no-nested-ternary': 'error',
      'no-param-reassign': 'error',
      'no-shadow': 'off',
      '@typescript-eslint/no-shadow': 'error'
    }
  },
  {
    files: ['apps/*/src/**/*.ts', 'packages/*/src/**/*.ts'],
    rules: {
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }]
    }
  },
  {
    files: ['apps/*/test/**/*.ts', 'packages/*/test/**/*.ts', 'scripts/release/**/*.ts'],
    plugins: { tests: { rules: { length: testLength } } },
    rules: { 'tests/length': 'error' }
  },
  {
    files: [
      'apps/*/test/unit/**/*.spec.ts',
      'apps/*/test/integration/**/*.spec.ts',
      'packages/*/test/unit/**/*.spec.ts'
    ],
    plugins: { vitest },
    rules: {
      'vitest/no-focused-tests': 'error',
      'vitest/no-disabled-tests': 'error',
      'vitest/no-identical-title': 'error',
      'vitest/valid-expect': 'error',
      'vitest/expect-expect': 'error',
      'vitest/no-conditional-expect': 'error'
    }
  },
  {
    // Clean Architecture boundary across ALL MCP apps: domain stays pure and IO/SDK free
    files: ['apps/*/src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/application/**',
                '**/infrastructure/**',
                '**/presentation/**',
                '**/container',
                '**/container.*',
                '@modelcontextprotocol/*',
                '@ihc/mcp-kit',
                '@ihc/mcp-kit/*',
                '@ihc/erp-core/http',
                '@ihc/erp-core/config',
                'node:fs',
                'node:fs/*',
                'node:path',
                'node:sqlite',
                'node:crypto'
              ],
              message:
                'MCP domain layer must stay pure and independent of SDK, HTTP, disk, or outer layers.'
            }
          ]
        }
      ]
    }
  },
  {
    // Clean Architecture boundary across ALL MCP apps: application depends only on domain and ports
    files: ['apps/*/src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/infrastructure/**',
                '**/presentation/**',
                '**/container',
                '**/container.*',
                '@modelcontextprotocol/*',
                '@ihc/mcp-kit',
                '@ihc/mcp-kit/*',
                '@ihc/erp-core/http',
                '@ihc/erp-core/config',
                'node:fs',
                'node:fs/*',
                'node:path',
                'node:sqlite',
                'node:crypto'
              ],
              message:
                'MCP application layer must depend on domain and ports, never SDK, HTTP, disk, or infrastructure.'
            }
          ]
        }
      ]
    }
  },
  {
    // Clean Architecture boundary across ALL MCP apps: presentation stays a thin humble layer over use cases
    files: ['apps/*/src/presentation/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/infrastructure/**',
                '**/container',
                '**/container.*',
                '@ihc/erp-core/http',
                '@ihc/erp-core/config',
                'node:fs',
                'node:fs/*',
                'node:sqlite',
                'node:crypto'
              ],
              message:
                'MCP presentation layer must delegate to application use cases, never infrastructure or I/O.'
            }
          ]
        }
      ]
    }
  },
  {
    // Shared pure primitives in @ihc/erp-core stay IO-free
    files: [
      'packages/erp-core/src/dates.ts',
      'packages/erp-core/src/errors.ts',
      'packages/erp-core/src/files.ts',
      'packages/erp-core/src/nested-form.ts',
      'packages/erp-core/src/index.ts'
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                './http',
                './http-helpers',
                './http-session',
                './config',
                'node:fs',
                'node:fs/*',
                'node:path',
                'node:os',
                'node:crypto',
                'node:sqlite'
              ],
              message: 'Pure @ihc/erp-core primitives must stay free of I/O, HTTP, and Node APIs.'
            }
          ]
        }
      ]
    }
  },
  {
    // Non-src config files & ambient .d.ts files (linted without TS projectService)
    files: ['**/*.config.*', '**/*.d.ts'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      parser: tseslint.parser
    }
  },
  {
    files: ['**/*.d.ts'],
    rules: {
      'no-unused-vars': 'off'
    }
  }
)
