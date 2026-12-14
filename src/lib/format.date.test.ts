import { describe, expect, it } from 'vitest'
import { formatDate, padDates } from './format'

describe('dates', () => {
  it('writes every date dd/mm/yyyy', () => {
    expect(formatDate('2028-03-18')).toBe('18/03/2028')
    expect(formatDate(new Date(2026, 11, 3, 23, 30))).toBe('03/12/2026')
    expect(formatDate('2026-12-13T10:00:00Z')).toMatch(/^\d{2}\/12\/2026$/)
    expect(formatDate(null)).toBeNull()
    expect(padDates('Fiorentina from 1/7/2029 to 30/6/2031, €1M p/a')).toBe(
      'Fiorentina from 01/07/2029 to 30/06/2031, €1M p/a',
    )
  })
})
