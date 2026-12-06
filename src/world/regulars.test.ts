import { describe, expect, it } from 'vitest'
import { profileScores, type StatProfile } from './profiles'
import { counted, FLOOR_MINUTES, regulars } from './regulars'
import type { SeasonStatsFile } from './stats'

const file = {
  league: { '1': 10, '2': 10, '3': 10, '4': 20, '5': 20 },
} as unknown as SeasonStatsFile

describe('regulars', () => {
  const stats = new Map([
    [1, { minutes: 3420 }], // league 10: 38 games
    [2, { minutes: 1260 }], // 14 games
    [3, { minutes: 200 }],
    [4, { minutes: 360 }], // league 20: 4 games so far
    [5, { minutes: 300 }],
  ])
  const r = regulars(stats, 50, file)
  it('needs a share of his own league’s minutes, never under 3 games', () => {
    expect(r.need(2)).toBe(1710)
    expect(r.isRegular(2)).toBe(false)
    expect(r.need(5)).toBe(FLOOR_MINUTES)
    expect(r.isRegular(5)).toBe(true)
    expect(r.scored(3)).toBe(false)
  })
  it('counts his own figures in full from the regular minutes and half a full season', () => {
    expect(r.trust(1)).toBe(1)
    expect(r.trust(2)).toBeCloseTo(1260 / 1710)
    expect(r.full(5)).toBe(1710) // a league just started: a regular, not yet trusted in full
    expect(r.trust(5)).toBeCloseTo(300 / 1710)
    expect(counted(1.2, 0.25, 0.4)).toBeCloseTo(0.6)
  })
})

describe('profile scores with few minutes', () => {
  const profile: StatProfile = {
    id: 't',
    name: 'Test',
    kind: 'position',
    positions: ['ST (C)'],
    metrics: [{ key: 'goals/90' }],
  }
  const players = [1, 2, 3, 4, 5, 6].map((id) => ({ id, positions: 'ST (C)' }))
  const stats = new Map([
    [1, { minutes: 3420, goals: 20 }],
    [2, { minutes: 3420, goals: 15 }],
    [3, { minutes: 3420, goals: 10 }],
    [4, { minutes: 3420, goals: 5 }],
    [5, { minutes: 1260, goals: 16 }], // injured striker: 14 games, 16 goals
    [6, { minutes: 360, goals: 3 }], // lucky sub: 4 games, 3 goals
  ])
  const out = profileScores(profile, players, stats, regulars(stats, 50))
  it('scores the injured striker at the top', () => {
    expect(out.get(5)!.score).toBe(100)
  })
  it('does not let a few lucky games beat the regulars', () => {
    expect(out.get(6)!.trust).toBeLessThan(1)
    expect(out.get(6)!.score).toBeLessThan(out.get(1)!.score)
  })
})

describe('regulars within leagues', () => {
  it('only players of the leagues compared with set the scale', () => {
    const stats = new Map([
      [1, { minutes: 3000 }],
      [2, { minutes: 3000 }],
    ]) as never
    const file = { league: { '1': 10, '2': 20 } } as never
    const r = regulars(stats, 50, file, undefined, new Set([20]))
    expect(r.isRegular(1)).toBe(false)
    expect(r.isRegular(2)).toBe(true)
    expect(r.scored(1)).toBe(true)
  })
})
