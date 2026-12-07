import { describe, expect, it } from 'vitest'
import { fitShape, oneOf } from './urlState'

describe('fitShape', () => {
  it('keeps values of the expected kind', () => {
    expect(fitShape<string[]>([], ['ST', 'AMC'])).toEqual(['ST', 'AMC'])
    expect(fitShape('', 'abc')).toBe('abc')
    expect(fitShape(0, 12)).toBe(12)
    expect(fitShape(false, true)).toBe(true)
    expect(fitShape<number | null>(null, 2026)).toBe(2026)
  })

  it('turns a single value into a list where a list is expected (?pos=ST)', () => {
    expect(fitShape<string[]>([], 'ST')).toEqual(['ST'])
    expect(fitShape<number[]>([], 5)).toEqual([5])
  })

  it('reads a number as text where text is expected', () => {
    expect(fitShape('', 123)).toBe('123')
  })

  it('falls back to the default for anything else', () => {
    expect(fitShape<string[]>([], { a: 1 })).toEqual([])
    expect(fitShape('', ['x'])).toBe('')
    expect(fitShape(0, 'abc')).toBe(0)
    expect(fitShape(0, NaN)).toBe(0)
    expect(fitShape(true, 'yes')).toBe(true)
  })
})

describe('oneOf', () => {
  const view = oneOf({ cards: true, table: true })
  it('reads the choices it lists', () => {
    expect(view.parse('table')).toBe('table')
    expect(view.format('cards')).toBe('cards')
  })
  it('refuses anything else, so the page falls back to its default', () => {
    expect(() => view.parse('grid')).toThrow()
    expect(() => view.parse('toString')).toThrow()
  })
})
