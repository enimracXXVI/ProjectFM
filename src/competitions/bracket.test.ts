import { describe, expect, it } from 'vitest'
import { bracket, type CupRound, type Tie } from './view'
import type { Fixture } from './types'

const side = (club: number) => ({ club, name: `Club ${club}` })
/** A one-leg tie: played when a winner is given. */
function tie(a: number, b: number, winner?: number): Tie {
  const played = winner !== undefined
  return {
    key: `${a}-${b}`,
    a: side(a),
    b: side(b),
    legs: [{ played } as Fixture],
    agg: played ? (winner === a ? [1, 0] : [0, 1]) : null,
  }
}
const round = (name: string, ties: Tie[]): CupRound => ({
  key: name,
  stages: [],
  code: null,
  phase: null,
  name,
  date: null,
  ties,
})

describe('bracket', () => {
  it('keeps the round of 16 when the quarter-finals are drawn only in part', () => {
    // Round of 16: four ties decided (1, 3, 5, 7 through), four still to play
    const r16 = round('Round of 16', [
      tie(1, 2, 1),
      tie(3, 4, 3),
      tie(5, 6, 5),
      tie(7, 8, 7),
      tie(9, 10),
      tie(11, 12),
      tie(13, 14),
      tie(15, 16),
    ])
    const qf = round('Quarter-finals', [tie(1, 3), tie(5, 7)])
    const cols = bracket([r16, qf])!
    expect(cols.map((c) => [c.name, c.slots.length])).toEqual([
      ['Round of 16', 8],
      ['Quarter-finals', 4],
      ['Semi-finals', 2],
      ['Final', 1],
    ])
    // The two quarter-finals drawn, then two places to be decided fed by the open ties
    expect(cols[1].slots.slice(0, 2).map((s) => s.tie?.key)).toEqual(['1-3', '5-7'])
    expect(cols[1].slots[2].tie).toBeNull()
    expect(cols[0].slots.map((s) => s.tie?.key)).toEqual([
      '1-2',
      '3-4',
      '5-6',
      '7-8',
      '9-10',
      '11-12',
      '13-14',
      '15-16',
    ])
  })
})
