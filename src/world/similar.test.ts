import { describe, expect, it } from 'vitest'
import { attributeSimilarity, performanceSimilarity } from './similar'

const role = { key: ['Finishing', 'Pace'], preferred: ['Dribbling'] }

describe('find similar', () => {
  it('attributes: the same player is 100, each point apart on average costs 10', () => {
    const a = { Finishing: 15, Pace: 14, Dribbling: 12, Tackling: 3 }
    expect(attributeSimilarity(a, a, role)).toBe(100)
    // Key attributes count double: 2·1 + 2·1 + 1·1 over 5 = 1 point apart
    expect(
      attributeSimilarity(a, { Finishing: 16, Pace: 13, Dribbling: 13, Tackling: 20 }, role),
    ).toBe(90)
    expect(attributeSimilarity(a, a, role, { target: 70, other: 60 })).toBe(95)
    expect(attributeSimilarity({}, a, role)).toBeNull()
  })
  it('performances: 100 minus the average percentile gap, with half the figures in common', () => {
    const t = [
      { key: 'g', pct: 90 },
      { key: 'x', pct: 80 },
    ]
    expect(
      performanceSimilarity(t, [
        { key: 'g', pct: 80 },
        { key: 'x', pct: 70 },
      ]),
    ).toBe(90)
    expect(performanceSimilarity(t, [{ key: 'g', pct: 80 }])).toBe(90)
    expect(performanceSimilarity(t, [])).toBeNull()
  })
})
