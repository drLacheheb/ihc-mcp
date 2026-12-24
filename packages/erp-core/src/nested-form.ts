export type FormPair = readonly [string, string]

function formatScalar(value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false'
  }
  if (typeof value === 'number' || typeof value === 'string') {
    return String(value)
  }
  return ''
}

function appendNestedParams(prefix: string, value: unknown, out: FormPair[]): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      if (prefix.endsWith('[]')) {
        out.push([prefix, formatScalar(item)])
      } else if (typeof item === 'object' && item !== null) {
        appendNestedParams(`${prefix}[${String(index)}]`, item, out)
      } else {
        appendNestedParams(`${prefix}[]`, item, out)
      }
    })
    return
  }
  if (typeof value === 'object' && value !== null) {
    for (const [key, nested] of Object.entries(value)) {
      const nextKey = prefix.length > 0 ? `${prefix}.${key}` : key
      appendNestedParams(nextKey, nested, out)
    }
    return
  }
  out.push([prefix, formatScalar(value)])
}

export function flattenNestedParams(data: Record<string, unknown>): FormPair[] {
  const out: FormPair[] = []
  for (const [key, value] of Object.entries(data)) {
    appendNestedParams(key, value, out)
  }
  return out
}

export function encodeFormPairs(pairs: readonly FormPair[]): string {
  const params = new URLSearchParams()
  for (const [key, value] of pairs) {
    params.append(key, value)
  }
  return params.toString()
}

export function serializeNestedForm(data: Record<string, unknown>): string {
  return encodeFormPairs(flattenNestedParams(data))
}
