import { describe, expect, it } from 'vitest'
import type { CompetitionsFile, Fixture, PlayerMatch, ReportPlayer } from './types'
import { leaders } from './view'

const fixture = (date: string, home: number, away: number) =>
  ({ date, home, away, homeShort: 'Fiorentina', awayShort: 'Porto', played: true }) as Fixture
const report = (id: number, goals: number, start = true): ReportPlayer =>
  ({ id, name: `P${id}`, start, on: null, off: null, goals, assists: 0, rating: 7 }) as ReportPlayer

describe('competition player stats', () => {
  it('count match-report games FM’s per-match records miss, once each', () => {
    const file = {
      club: 1,
      competitions: [
        { id: 5, fixtures: [fixture('2026-09-17', 1, 2), fixture('2026-10-01', 2, 1)] },
      ],
      // FM's records only have the first game
      playerMatches: [
        {
          comp: 5,
          date: '2026-09-17',
          uniqueId: 10,
          name: 'P10',
          club: 1,
          clubName: 'Fiorentina',
          goals: 1,
          assists: 0,
          rating: 7,
        } as PlayerMatch,
      ],
      squads: [
        {
          date: '2026-09-17',
          home: 1,
          away: 2,
          homeSquad: [],
          awaySquad: [],
          homePlayers: [report(10, 1)],
        },
        {
          date: '2026-10-01',
          home: 2,
          away: 1,
          homeSquad: [],
          awaySquad: [],
          awayPlayers: [report(10, 2), report(11, 0, false)],
        },
      ],
    } as unknown as CompetitionsFile
    const p10 = leaders(file, 5).find((l) => l.key === '10')
    expect(p10).toMatchObject({ apps: 2, goals: 3 })
    // An unused substitute did not play
    expect(leaders(file, 5).find((l) => l.key === '11')).toBeUndefined()
  })
})
