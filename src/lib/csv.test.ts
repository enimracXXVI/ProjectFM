import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('quotes text with commas, whatever the separator', () => {
    expect(toCsv(['Positions'], [['AM (RL), ST (C)']], { separator: ',', decimal: '.' })).toBe(
      'Positions\r\n"AM (RL), ST (C)"',
    )
    expect(toCsv(['Positions'], [['AM (RL), ST (C)']], { separator: ';', decimal: ',' })).toBe(
      'Positions\r\n"AM (RL), ST (C)"',
    )
  })
  it('uses the separator and decimal mark, quoting where needed', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['x;y', 1.234],
          [null, 3],
        ],
        { separator: ';', decimal: ',' },
      ),
    ).toBe('a;b\r\n"x;y";1,23\r\n;3')
  })
})
