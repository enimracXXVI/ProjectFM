import { describe, expect, it } from 'vitest'
import type { CompetitionsFile, Fixture } from './types'
import { mergeCompetitions } from './storage'

const fx = (date: string, played: boolean) =>
  ({ date, home: 1, away: 2, played, hg: played ? 1 : null, ag: played ? 0 : null }) as Fixture
const file = (fixtures: Fixture[]) =>
  ({
    club: 1,
    season: 2026,
    competitions: [{ id: 7, fixtures }],
    playerMatches: [],
  }) as unknown as CompetitionsFile

describe('saving a season over the stored copy', () => {
  it('keeps played games the newer import no longer has, drops moved unplayed ones', () => {
    const older = file([fx('2026-08-20', true), fx('2026-09-10', false)])
    const newer = file([fx('2026-12-01', true)])
    const dates = mergeCompetitions(older, newer).competitions[0].fixtures.map((f) => f.date)
    expect(dates.sort()).toEqual(['2026-08-20', '2026-12-01'])
  })

  it('keeps a score read earlier when the newer read has none', () => {
    const older = file([fx('2026-08-20', true)])
    const newer = file([{ ...fx('2026-08-20', true), hg: null, ag: null }])
    const f = mergeCompetitions(older, newer).competitions[0].fixtures[0]
    expect([f.hg, f.ag, f.played]).toEqual([1, 0, true])
  })
})
