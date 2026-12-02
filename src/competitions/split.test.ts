import { describe, expect, it } from 'vitest'
import { onlySeason, splitBySeason } from './split'
import type { CompetitionsFile } from './types'

const fx = (date: string, season: number) => ({ date, season }) as never
const file = {
  version: 1,
  club: 1,
  clubName: 'Fiorentina',
  season: 2026,
  competitions: [
    {
      id: 1,
      databaseId: 32,
      onlyMine: false,
      stages: [],
      fixtures: [fx('2027-05-30', 2026), fx('2027-08-22', 2027)],
    },
    { id: 2, databaseId: 104551, onlyMine: false, stages: [], fixtures: [fx('2027-07-16', 2027)] },
  ],
  playerMatches: [
    { comp: 1, date: '2027-05-30' },
    { comp: 2, date: '2027-07-16' },
  ],
  squads: [{ date: '2027-05-30' }, { date: '2027-07-16' }],
  injuries: [{ uniqueId: 1 }],
} as unknown as CompetitionsFile

describe('competitions by season', () => {
  it('keeps only the season’s fixtures and their rows', () => {
    const old = onlySeason(file, 2026)
    expect(old.competitions.map((c) => c.id)).toEqual([1])
    expect(old.playerMatches).toHaveLength(1)
    expect(old.squads).toHaveLength(1)
  })
  it('splits a file into its seasons, injuries with the newest', () => {
    const parts = splitBySeason(file)
    expect(parts.map((p) => p.season)).toEqual([2026, 2027])
    expect(parts[0].injuries).toEqual([])
    expect(parts[1].competitions.map((c) => c.id)).toEqual([1, 2])
  })
})
