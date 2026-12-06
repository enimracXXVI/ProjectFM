import { describe, expect, it } from 'vitest'
import { myLeagueId, nearLevelIds } from './benchmarks'

describe('leagues at your level', () => {
  const leagues = {
    '1': { level: 80 },
    '2': { level: 40 },
    '3': { level: 42 },
    '4': { level: 37 },
    '5': { level: 60 },
    '6': { level: 41, notInSave: true },
  }
  it('takes yours first, then the closest in level', () => {
    expect(nearLevelIds(leagues, 2, 3)).toEqual([2, 3, 4])
    expect(nearLevelIds(leagues, 99, 3)).toEqual([])
  })
  it('finds your league from your first-team players', () => {
    const row = (club: string, league: number, team = 0) => {
      const r: unknown[] = []
      r[5] = club
      r[28] = league
      r[31] = team
      return r
    }
    const rows = [row('Mine', 2), row('Mine', 2), row('Mine', 7, 1), row('Other', 1)] as never
    expect(myLeagueId(rows, 'Mine')).toBe(2)
    expect(myLeagueId(rows, null)).toBeNull()
  })
})
