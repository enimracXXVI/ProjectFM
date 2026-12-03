import { describe, expect, it } from 'vitest'
import { pack } from './Masonry'

describe('pack', () => {
  it('goes left to right without weights', () => {
    expect(pack(5, 2)).toEqual([
      [0, 2, 4],
      [1, 3],
    ])
  })
  it('balances the columns by weight, keeping the order inside each', () => {
    // The two tallest never share a column
    const cols = pack(4, 2, [13, 6, 11, 4])
    expect(cols).toEqual([
      [0, 3],
      [1, 2],
    ])
  })
})
