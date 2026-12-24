import { McpDomainError } from './errors'

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const DMY_DATE_RE = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/

function validateCalendarParts(year: number, month: number, day: number): string {
  const probe = new Date(Date.UTC(year, month - 1, day))
  const valid =
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  if (!valid) {
    throw new McpDomainError(
      'VALIDATION',
      `Invalid calendar date: ${String(year)}-${String(month)}-${String(day)}.`,
      'Provide a real date in YYYY-MM-DD or dd/MM/yyyy format (for example, 2026-12-24).'
    )
  }
  const yyyy = String(year).padStart(4, '0')
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function normalizeIsoDate(raw: string | Date | null | undefined): string | null {
  if (raw === null || raw === undefined) {
    return null
  }
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      throw new McpDomainError('VALIDATION', 'Received an invalid Date object.')
    }
    return validateCalendarParts(raw.getUTCFullYear(), raw.getUTCMonth() + 1, raw.getUTCDate())
  }
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return null
  }
  const isoMatch = ISO_DATE_RE.exec(trimmed)
  if (isoMatch) {
    return validateCalendarParts(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]))
  }
  const dmyMatch = DMY_DATE_RE.exec(trimmed)
  if (dmyMatch) {
    return validateCalendarParts(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]))
  }
  throw new McpDomainError(
    'VALIDATION',
    `Invalid date "${trimmed}". Expected YYYY-MM-DD or dd/MM/yyyy.`,
    'Format dates like 2026-12-24 or 24/12/2026.'
  )
}

export function todayIsoDate(referenceDate: Date = new Date()): string {
  return validateCalendarParts(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth() + 1,
    referenceDate.getUTCDate()
  )
}

export function isoToDmy(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return ''
  }
  const normalized = normalizeIsoDate(isoDate)
  if (!normalized) {
    return ''
  }
  const [year, month, day] = normalized.split('-')
  return `${day ?? ''}/${month ?? ''}/${year ?? ''}`
}

export interface ShelfLifeInput {
  readonly invoiceDateIso: string
  readonly expiryDateIso: string
  readonly period: number | null
  readonly category: string | null
}

function parseIsoUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1))
}

export function isBelowMinimumShelfLife(input: ShelfLifeInput): boolean {
  if (!input.period || !input.category) {
    return false
  }
  const inv = parseIsoUtc(input.invoiceDateIso)
  const exp = parseIsoUtc(input.expiryDateIso)
  const cat = input.category.trim()
  if (cat === 'Day') {
    return (exp.getTime() - inv.getTime()) / 86_400_000 < input.period
  }
  if (cat === 'Month') {
    const diffMonths =
      (exp.getUTCFullYear() - inv.getUTCFullYear()) * 12 + (exp.getUTCMonth() - inv.getUTCMonth())
    return diffMonths < input.period
  }
  if (cat === 'Year') {
    return exp.getUTCFullYear() - inv.getUTCFullYear() < input.period
  }
  return false
}
