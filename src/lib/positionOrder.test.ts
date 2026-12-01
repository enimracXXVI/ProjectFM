import { describe, expect, it } from 'vitest'
import type { PlayerRow } from '../data/db'
import { DEFAULT_POSITION_ORDER as O, positionRank } from './positionOrder'

const p = (positions: string, ratings = '') =>
  ({ positions, extra: { 'Reader positions': ratings } }) as unknown as PlayerRow

describe('positionRank', () => {
  it('takes the best rating, the earlier position on a tie', () => {
    expect(O[positionRank(p('D (RL)', 'DL:20 DR:20 DC:15'), O)]).toBe('DR')
    expect(O[positionRank(p('D (C), DM', 'DC:14 DM:19'), O)]).toBe('DM')
  })
  it('uses the listed positions without ratings', () => {
    expect(O[positionRank(p('AM (L), ST (C)'), O)]).toBe('AML')
    expect(O[positionRank(p('GK'), O)]).toBe('GK')
  })
})
