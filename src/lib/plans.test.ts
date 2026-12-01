import { describe, expect, it } from 'vitest'
import { hasPlan, planOf, planPatch } from './plans'

describe('plans', () => {
  it('reads and writes a plan in extra', () => {
    const patch = planPatch({ kind: 'promote', team: 'first', rivals: ['a', 'b'] })
    expect(patch).toEqual({ plan: 'promote', planTeam: 'first', rivals: 'a,b' })
    const p = { extra: patch as Record<string, string> }
    expect(planOf(p)).toEqual({ kind: 'promote', team: 'first', rivals: ['a', 'b'] })
    expect(hasPlan(p, 'rivals')).toBe(true)
    expect(planPatch({ kind: 'sell', team: 'first', rivals: [] })).toEqual({
      plan: 'sell',
      planTeam: null,
      rivals: null,
    })
  })
})
