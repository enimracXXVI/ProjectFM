import { describe, expect, it } from 'vitest'
import { ATTRIBUTE_INFO } from '../data/attributeInfo'
import { DEFAULT_ROLES } from '../data/roles'
import fixture from '../import/fixtures/squad-attributes.json'
import type { AttributeValue } from '../import/types'
import {
  DEFAULT_ROLE_WEIGHTS as W,
  allRoleFits,
  overallScore,
  parsePositions,
  roleScore,
} from './roleFit'

const role = (id: string) => DEFAULT_ROLES.find((r) => r.id === id)!

describe('default roles', () => {
  it('has 79 FM27 roles using known attribute names', () => {
    expect(DEFAULT_ROLES).toHaveLength(79)
    for (const r of DEFAULT_ROLES) {
      for (const a of [...r.key, ...r.preferred])
        expect(ATTRIBUTE_INFO[a], `${r.id}: ${a}`).toBeDefined()
      expect(r.positions.length, r.id).toBeGreaterThan(0)
    }
  })
})

describe('parsePositions', () => {
  it('expands FM position text', () => {
    expect(parsePositions('D/WB (RL), M/AM (R)')).toEqual([
      'D (R)',
      'D (L)',
      'WB (R)',
      'WB (L)',
      'M (R)',
      'AM (R)',
    ])
    expect(parsePositions('DM, M (C)')).toEqual(['DM', 'M (C)'])
    expect(parsePositions('GK')).toEqual(['GK'])
    expect(parsePositions(null)).toEqual([])
  })
})

describe('roleScore', () => {
  it('scores 0 for all 1s and 100 for all 20s', () => {
    const r = role('p')
    const all = (v: number) => Object.fromEntries(Object.keys(ATTRIBUTE_INFO).map((a) => [a, v]))
    expect(roleScore(all(1), r, W)).toBe(0)
    expect(roleScore(all(20), r, W)).toBe(100)
  })

  it('rewards the role key attributes', () => {
    const base = Object.fromEntries(Object.keys(ATTRIBUTE_INFO).map((a) => [a, 10]))
    const poacher = { ...base, Finishing: 18, Heading: 17, 'Off The Ball': 17 }
    expect(roleScore(poacher, role('p'), W)!).toBeGreaterThan(roleScore(poacher, role('ccb'), W)!)
  })

  it('returns null without enough key attributes', () => {
    expect(roleScore({ Pace: 15 }, role('p'), W)).toBeNull()
  })

  it('ranks real squad players sensibly', () => {
    const players = fixture.players as {
      name: string
      positions: string | null
      attributes: Record<string, AttributeValue>
    }[]
    const fit = (name: string) => {
      const p = players.find((x) => x.name === name)!
      return allRoleFits(p.attributes, p.positions, DEFAULT_ROLES, W)
    }
    // A centre-back's best natural role should be a centre-back role
    const cb = fit('Marin Pongračić').find((f) => f.natural)!
    expect(cb.role.positions).toContain('D (C)')
    // A goalkeeper only gets goalkeeper roles among his natural ones
    expect(
      fit('Luca Lezzerini')
        .filter((f) => f.natural)
        .every((f) => f.role.positions.includes('GK')),
    ).toBe(true)
  })
})

describe('role fit: fixed share for the other attributes', () => {
  const all = (v: number) => Object.fromEntries(Object.keys(ATTRIBUTE_INFO).map((a) => [a, v]))
  const roleFitWith = (r: ReturnType<typeof role>, roleValue: number, otherValue: number) => {
    const named = new Set([...r.key, ...r.preferred])
    const attrs = Object.fromEntries(
      Object.keys(ATTRIBUTE_INFO).map((a) => [a, named.has(a) ? roleValue : otherValue]),
    )
    return roleScore(attrs, r, W)!
  }

  it('counts the other attributes 15% in every role, whatever its size', () => {
    const sizes = DEFAULT_ROLES.filter((r) => !r.positions.includes('GK')).map((r) => ({
      r,
      n: r.key.length + r.preferred.length,
    }))
    const small = sizes.reduce((a, b) => (b.n < a.n ? b : a)).r
    const big = sizes.reduce((a, b) => (b.n > a.n ? b : a)).r
    // Role attributes 20, the rest 1: 85% of the way in both
    expect(roleFitWith(small, 20, 1)).toBe(85)
    expect(roleFitWith(big, 20, 1)).toBe(85)
    expect(roleScore(all(10), small, W)).toBe(roleScore(all(10), big, W))
  })

  it('never lets an attribute the role does not list outweigh a key one', () => {
    const r = DEFAULT_ROLES.find(
      (x) => x.key.includes('Heading') && !x.key.includes('Pace') && !x.preferred.includes('Pace'),
    )!
    const base = all(10)
    const fast = roleScore({ ...base, Pace: 20 }, r, W)!
    const header = roleScore({ ...base, Heading: 20 }, r, W)!
    expect(header).toBeGreaterThan(fast)
  })
})

describe('overallScore', () => {
  const all = (v: number) => Object.fromEntries(Object.keys(ATTRIBUTE_INFO).map((a) => [a, v]))
  it('scales 1s to 0 and 20s to 100', () => {
    expect(overallScore(all(1), 'D (C)', W)).toBe(0)
    expect(overallScore(all(20), 'ST (C)', W)).toBe(100)
  })
  it('ignores CA, PA and hidden attributes', () => {
    const base = all(10)
    expect(overallScore({ ...base, CA: 200, Consistency: 20 }, 'M (C)', W)).toBe(
      overallScore(base, 'M (C)', W),
    )
  })
  it('judges keepers on keeper attributes, outfielders on outfield ones', () => {
    const keeperSkills = { ...all(10), Handling: 20, Reflexes: 20 }
    expect(overallScore(keeperSkills, 'GK', W)!).toBeGreaterThan(overallScore(all(10), 'GK', W)!)
    expect(overallScore(keeperSkills, 'D (C)', W)).toBe(overallScore(all(10), 'D (C)', W))
  })
  it('says nothing with most attributes unknown', () => {
    expect(overallScore({ Pace: 15, Finishing: 14 }, 'ST (C)', W)).toBeNull()
  })
})
