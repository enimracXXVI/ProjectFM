import { describe, expect, it } from 'vitest'
import { pizzaParts, pizzaScore } from './pizza'
import type { StatProfile } from './profiles'
import { regulars } from './regulars'

const profile: StatProfile = {
  id: 'st',
  name: 'Striker',
  kind: 'position',
  positions: ['ST (C)'],
  metrics: [{ key: 'goals/90' }, { key: 'possession_lost/90', low: true }],
}
const players = [
  { id: 1, positions: 'ST (C)', league: 1 },
  { id: 2, positions: 'ST (C)', league: 1 },
  { id: 3, positions: 'ST (C)', league: 2 },
  { id: 4, positions: 'D (C)', league: 1 },
]
const stats = new Map([
  [1, { minutes: 3420, goals: 10, possession_lost: 100 }],
  [2, { minutes: 3420, goals: 2, possession_lost: 200 }],
  [3, { minutes: 3420, goals: 5, possession_lost: 150 }],
  [4, { minutes: 3420, goals: 1, possession_lost: 50 }],
])

describe('pizzaParts', () => {
  it('measures against the position pool, lower-is-better turned round', () => {
    const { parts, poolSize } = pizzaParts(profile, [1], players, stats, regulars(stats, 50))
    expect(poolSize).toBe(3)
    expect(parts.get(1)!.map((p) => p.pct)).toEqual([83, 83])
  })
  it('measures a player outside the pool too, and can keep to one league', () => {
    const { parts, poolSize } = pizzaParts(profile, [4], players, stats, regulars(stats, 50), 1)
    expect(poolSize).toBe(2)
    expect(parts.get(4)![0].pct).toBe(0)
    expect(pizzaScore(parts.get(4)!)).toBe(50)
  })
  it('draws a player with few minutes at his own figure; only the score weighs minutes', () => {
    const few = new Map([...stats, [5, { minutes: 300, goals: 1, possession_lost: 10 }]])
    const pool = [...players, { id: 5, positions: 'ST (C)', league: 1 }]
    const { parts } = pizzaParts(profile, [5], pool, few, regulars(few, 50))
    // 0.3 goals/90 is above every regular: top of the slice, as the popover's value says
    expect(parts.get(5)![0].pct).toBe(100)
    expect(parts.get(5)![0].scorePct).toBeLessThan(100)
    expect(pizzaScore(parts.get(5)!)).toBeLessThan(100)
  })
})
