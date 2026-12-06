import { describe, expect, it } from 'vitest'
import { caBase, caOfRows, earlierSeasons, latestSeason, type CaHistory } from './caHistory'

const history: CaHistory = {
  version: 1,
  seasons: { '2025': { '1': 120 }, '2026': { '1': 130, '2': 90 }, '2027': { '1': 141 } },
  at: { '2025': '2026-06-30', '2026': '2027-06-30', '2027': '2027-09-04' },
}

describe('CA history', () => {
  it('compares with the season before by default', () => {
    expect(latestSeason(history)).toBe(2027)
    expect(earlierSeasons(history, 2027)).toEqual([2026, 2025])
    const base = caBase(history, 2027)!
    expect(base.season).toBe(2026)
    expect(base.ca.get(1)).toBe(130)
    expect(base.at).toBe('2027-06-30')
  })
  it('takes an older season when picked, nothing when there is none before', () => {
    expect(caBase(history, 2027, 2025)!.ca.get(1)).toBe(120)
    expect(caBase(history, 2027, 2030)!.season).toBe(2026)
    expect(caBase(history, 2025)).toBeNull()
  })
  it('reads CA from world rows, skipping unknown', () => {
    expect(
      caOfRows([
        [5, 'A', 20, 0, 0, 0, 0, 0, 0, 133],
        [6, 'B', 20, 0, 0, 0, 0, 0, 0, null],
      ]),
    ).toEqual({
      '5': 133,
    })
  })
})
