import { describe, expect, it } from 'vitest'
import type { PlayerRow } from '../data/db'
import { DEFAULT_ROLES } from '../data/roles'
import { DEFAULT_ROLE_WEIGHTS } from '../lib/roleFit'
import {
  assign,
  benchCover,
  bestXi,
  footSides,
  gradeTactic,
  playsPosition,
  suggestions,
  withPlayer,
} from './analysis'
import type { TacticSlot } from './types'

const ctx = { roles: DEFAULT_ROLES, weights: DEFAULT_ROLE_WEIGHTS }
const all = (v: number) =>
  Object.fromEntries(
    [...new Set(DEFAULT_ROLES.flatMap((r) => [...r.key, ...r.preferred]))].map((a) => [a, v]),
  )
const player = (id: string, positions: string, level: number): PlayerRow =>
  ({ id, name: id, positions, attributes: all(level), extra: {}, in_squad: true }) as never

const gkRole = DEFAULT_ROLES.find((r) => r.positions.includes('GK') && r.phase === 'ip')!
const stRole = DEFAULT_ROLES.find((r) => r.positions.includes('ST (C)') && r.phase === 'ip')!
const slots: TacticSlot[] = [
  { position: 'GK', role: gkRole.id, player: null },
  { position: 'ST', role: stRole.id, player: null },
]

describe('tactic analysis', () => {
  it('assigns at the lowest total cost', () => {
    expect(
      assign([
        [4, 1, 3],
        [2, 0, 5],
      ]),
    ).toEqual([1, 0])
  })

  it('knows who can play a position', () => {
    expect(playsPosition(player('a', 'D (RC), DM', 10), 'DC')).toBe(true)
    expect(playsPosition(player('a', 'D (RC), DM', 10), 'ST')).toBe(false)
    expect(playsPosition(player('a', 'ST', 10), 'ST')).toBe(true)
  })

  it('picks the best XI, each player in a position he can play, locks kept', () => {
    const squad = [
      player('keeper', 'GK', 12),
      player('star', 'ST (C)', 18),
      player('sub', 'ST (C)', 10),
    ]
    expect(bestXi(slots, squad, ctx, new Set())).toEqual(['keeper', 'star'])
    const locked = [{ ...slots[0] }, { ...slots[1], player: 'sub' }]
    expect(bestXi(locked, squad, ctx, new Set([1]))).toEqual(['keeper', 'sub'])
  })

  it('grades, suggests a better player and finds bench cover', () => {
    const squad = [
      player('keeper', 'GK', 12),
      player('star', 'ST (C)', 18),
      player('sub', 'ST (C)', 10),
    ]
    const xi = [
      { ...slots[0], player: 'keeper' },
      { ...slots[1], player: 'sub' },
    ]
    const { fits, team } = gradeTactic(xi, squad, ctx)
    expect(fits[1].score).toBeLessThan(fits[0].score!)
    expect(team).not.toBeNull()
    expect(suggestions(xi, squad, ctx).some((s) => s.kind === 'player' && s.value === 'star')).toBe(
      true,
    )
    expect(benchCover(xi, squad, ctx)[1]?.player.id).toBe('star')
  })
})

describe('suggestions with players already in the XI', () => {
  it('does not suggest a swap that only moves the loss to the other slot', () => {
    const squad = [player('a', 'ST (C)', 18), player('b', 'ST (C)', 10)]
    const two = [
      { ...slots[1], player: 'a' },
      { ...slots[1], player: 'b' },
    ]
    expect(suggestions(two, squad, ctx).filter((s) => s.kind === 'player')).toEqual([])
  })

  it('never swaps a locked slot', () => {
    const squad = [player('keeper', 'GK, ST (C)', 18), player('b', 'GK, ST (C)', 6)]
    const xi = [
      { ...slots[0], player: 'b' },
      { ...slots[1], player: 'keeper' },
    ]
    const tips = suggestions(xi, squad, ctx, 5, new Set([1]))
    expect(tips.filter((s) => s.kind === 'player')).toEqual([])
  })
})

describe('withPlayer', () => {
  it('swaps when the player is already in another slot', () => {
    const slots = [
      { position: 'ST' as const, player: 'a' },
      { position: 'DC' as const, player: 'b' },
      { position: 'GK' as const, player: null },
    ]
    expect(withPlayer(slots, 0, 'b').map((s) => s.player)).toEqual(['b', 'a', null])
    expect(withPlayer(slots, 2, 'a').map((s) => s.player)).toEqual([null, 'b', 'a'])
    expect(withPlayer(slots, 1, 'c').map((s) => s.player)).toEqual(['a', 'c', null])
  })
})

describe('footSides', () => {
  it('puts the more left-footed centre-back on the left', () => {
    const slots = [
      { position: 'DC' as const, player: 'a' },
      { position: 'DC' as const, player: 'b' },
    ]
    const squad = [
      { id: 'a', left_foot: 'Weak', right_foot: 'Very Strong' },
      { id: 'b', left_foot: 'Very Strong', right_foot: 'Weak' },
    ] as never
    const foot = (p: { id: string }) =>
      p.id === 'a' ? { left: 1, right: 5 } : { left: 5, right: 1 }
    expect(footSides(slots, ['a', 'b'], squad, foot)).toEqual(['b', 'a'])
    expect(footSides(slots, ['a', 'b'], squad, foot, () => false)).toEqual(['a', 'b'])
    expect(footSides(slots, ['b', 'a'], squad, foot)).toEqual(['b', 'a'])
  })
})
