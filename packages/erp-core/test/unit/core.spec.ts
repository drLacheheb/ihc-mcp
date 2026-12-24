import { describe, expect, it } from 'vitest'

import {
  isBelowMinimumShelfLife,
  isoToDmy,
  McpDomainError,
  normalizeIsoDate,
  sanitizeDownloadFilename,
  serializeNestedForm,
  todayIsoDate,
  validatePdfBytes
} from '../../src'

describe('@ihc/erp-core shared primitives', () => {
  it.each([
    { raw: '2026-12-24', expectedIso: '2026-12-24', expectedDmy: '24/12/2026' },
    { raw: '24/12/2026', expectedIso: '2026-12-24', expectedDmy: '24/12/2026' },
    { raw: '5-1-2027', expectedIso: '2027-01-05', expectedDmy: '05/01/2027' },
    { raw: new Date(Date.UTC(2026, 1, 28)), expectedIso: '2026-02-28', expectedDmy: '28/02/2026' }
  ])('normalizes valid date into ISO $expectedIso and DMY $expectedDmy', (c) => {
    expect(normalizeIsoDate(c.raw)).toBe(c.expectedIso)
    expect(isoToDmy(c.expectedIso)).toBe(c.expectedDmy)
  })

  it.each(['2026-02-30', '31/04/2026', 'not-a-date', '13/13/2026'])(
    'rejects invalid calendar date %s with a validation error',
    (badDate) => {
      expect(() => normalizeIsoDate(badDate)).toThrow(McpDomainError)
    }
  )

  it('formats a deterministic injected reference date via todayIsoDate', () => {
    expect(todayIsoDate(new Date(Date.UTC(2026, 11, 24)))).toBe('2026-12-24')
  })

  it.each([
    {
      category: 'Day',
      period: 30,
      invoiceDateIso: '2026-12-24',
      expiryDateIso: '2027-01-10',
      expected: true
    },
    {
      category: 'Day',
      period: 30,
      invoiceDateIso: '2026-12-24',
      expiryDateIso: '2027-02-01',
      expected: false
    },
    {
      category: 'Month',
      period: 6,
      invoiceDateIso: '2026-12-24',
      expiryDateIso: '2027-02-01',
      expected: true
    },
    {
      category: 'Month',
      period: 6,
      invoiceDateIso: '2026-12-24',
      expiryDateIso: '2027-07-01',
      expected: false
    },
    {
      category: 'Year',
      period: 1,
      invoiceDateIso: '2026-12-24',
      expiryDateIso: '2026-12-31',
      expected: true
    },
    {
      category: 'Year',
      period: 1,
      invoiceDateIso: '2026-12-24',
      expiryDateIso: '2028-12-24',
      expected: false
    }
  ])('evaluates $category shelf-life boundary ($period) as $expected', (c) => {
    expect(isBelowMinimumShelfLife(c)).toBe(c.expected)
  })

  it('serializes nested objects into dot notation and formats domain errors', () => {
    const encoded = serializeNestedForm({
      models: [{ Id: 0, Item: { Id: 55, IsExpired: true } }]
    })
    const params = new URLSearchParams(encoded)
    expect(params.get('models[0].Item.Id')).toBe('55')
    expect(params.get('models[0].Item.IsExpired')).toBe('true')

    const err = new McpDomainError('VALIDATION', 'Bad input', 'Retry with valid ID')
    expect(err.formatForAgent()).toContain('[VALIDATION] Bad input')
    expect(err.formatForAgent()).toContain('Next step: Retry with valid ID')
  })

  it('validates PDF magic bytes and sanitizes download filenames', () => {
    const validPdf = new TextEncoder().encode('%PDF-1.7\nbody')
    expect(() => {
      validatePdfBytes(validPdf, 'ok.pdf')
    }).not.toThrow()
    expect(() => {
      validatePdfBytes(new Uint8Array(), 'empty.pdf')
    }).toThrow(McpDomainError)
    expect(() => {
      validatePdfBytes(new TextEncoder().encode('<html>error</html>'), 'bad.pdf')
    }).toThrow(McpDomainError)
    expect(sanitizeDownloadFilename('../../etc/invoice.pdf', 'fallback.pdf')).toBe('invoice.pdf')
    expect(sanitizeDownloadFilename('..', 'fallback.pdf')).toBe('fallback.pdf')
  })
})
