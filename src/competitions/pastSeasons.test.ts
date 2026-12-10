import { describe, expect, it } from 'vitest'
import type { CompetitionsFile, Fixture } from './types'
import { pastSeasonParts } from './split'

const fx = (date: string, season: number, played = true) =>
  ({
    date,
    season,
    home: 1,
    away: 2,
    played,
    hg: played ? 1 : null,
    ag: played ? 0 : null,
  }) as Fixture
const save = (fixtures: Fixture[]) =>
  ({
    version: 1,
    club: 1,
    season: 2027,
    competitions: [{ id: 22, fixtures }],
    playerMatches: [],
  }) as unknown as CompetitionsFile
const seasons = (f: CompetitionsFile, latest: string | null) =>
  pastSeasonParts(f, latest, 7).map((p) => p.season)

describe('importing a save older than the last import', () => {
  it('adds the save’s own season when it has ended since (a save from 30 May)', () => {
    const may = save([
      fx('2027-05-23', 2026),
      fx('2027-05-30', 2026),
      fx('2027-08-22', 2027, false),
    ])
    expect(seasons(may, '2028-01-28')).toEqual([2026])
  })
  it('adds last season from a save made early in the next one (2 September)', () => {
    const sept = save([
      fx('2027-05-30', 2026),
      fx('2027-08-22', 2027),
      fx('2027-09-14', 2027, false),
    ])
    expect(seasons(sept, '2028-01-28')).toEqual([2026])
  })
  it('adds nothing of the season still being played', () => {
    const sept = save([fx('2027-08-22', 2027), fx('2027-09-14', 2027, false)])
    expect(seasons(sept, '2028-01-28')).toEqual([])
  })
  it('adds nothing without a last import date', () => {
    expect(seasons(save([fx('2027-05-30', 2026)]), null)).toEqual([])
  })
})
