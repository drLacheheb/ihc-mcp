import { McpDomainError } from '@ihc/erp-core'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

export const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true
} as const

export const WRITE_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false
} as const

export const IDEMPOTENT_WRITE_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true
} as const

export const DESTRUCTIVE_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true
} as const

export function structuredToolResult(data: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    structuredContent: data
  }
}

function formatErrorMessage(error: unknown): string {
  if (error instanceof McpDomainError) {
    return error.formatForAgent()
  }
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

export function errorToolResult(error: unknown): CallToolResult {
  return {
    isError: true,
    content: [{ type: 'text', text: formatErrorMessage(error) }]
  }
}

export function executeTool<TArgs, TResult extends object>(
  run: (args: TArgs) => Promise<TResult>
): (args: TArgs) => Promise<CallToolResult> {
  return async (args: TArgs) => {
    try {
      const result = await run(args)
      return structuredToolResult(result as Record<string, unknown>)
    } catch (error: unknown) {
      return errorToolResult(error)
    }
  }
}

export function userPromptResult(lines: readonly string[]) {
  return {
    messages: [
      {
        role: 'user' as const,
        content: {
          type: 'text' as const,
          text: lines.filter((line) => line.length > 0).join('\n')
        }
      }
    ]
  }
}
