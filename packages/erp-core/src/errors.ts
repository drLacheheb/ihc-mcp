export type McpDomainErrorCode =
  'VALIDATION' | 'AUTHENTICATION' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'NETWORK' | 'PROTOCOL'

export class McpDomainError extends Error {
  readonly code: McpDomainErrorCode
  readonly recoveryHint: string | undefined

  constructor(code: McpDomainErrorCode, message: string, recoveryHint?: string) {
    super(message)
    this.name = 'McpDomainError'
    this.code = code
    this.recoveryHint = recoveryHint
  }

  formatForAgent(): string {
    if (this.recoveryHint) {
      return `[${this.code}] ${this.message}\nNext step: ${this.recoveryHint}`
    }
    return `[${this.code}] ${this.message}`
  }
}
