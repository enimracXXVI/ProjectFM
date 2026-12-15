import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../data/config'
import { analysisGames, gameState, goalTiming, record, splits, xgVsResult } from './analysis'
import type { CompetitionsFile, Fixture, MatchEvent, TeamStats } from './types'

const ME = 1
const fx = (
  date: string,
  home: number,
  away: number,
  hg: number,
  ag: number,
  events: MatchEvent[],
): Fixture =>
  ({
    stage: null,
    round: 0,
    roundIndex: 0,
    date,
    time: null,
    season: 2026,
    home,
    homeName: `Club ${home}`,
    homeShort: `C${home}`,
    homeSlot: 0,
    away,
    awayName: `Club ${away}`,
    awayShort: `C${away}`,
    awaySlot: 0,
    hg,
    ag,
    played: true,
    neutral: false,
    stadium: null,
    leg: null,
    events,
  }) as Fixture

const team = (xg: number, poss: number) =>
  ({ expected_goals: xg, possession_percent: poss }) as TeamStats

// Serie A (databaseId 32 is a league in the default config)
const games = [
  // Won 2-1 at home after conceding first, on less xG
  fx('2026-08-20', ME, 2, 2, 1, [
    [1, 0, 10, 0, 'a', null],
    [0, 0, 50, 0, 'b', null],
    [0, 0, 90, 3, 'c', null],
  ]),
  // Lost 1-2 away after leading, on more xG
  fx('2026-08-27', 3, ME, 2, 1, [
    [1, 0, 20, 0, 'd', null],
    [0, 0, 70, 0, 'e', null],
    [0, 2, 88, 0, 'f', null],
  ]),
  fx('2026-09-03', ME, 3, 0, 0, []),
]
const file: CompetitionsFile = {
  version: 1,
  club: ME,
  clubName: 'Me',
  season: 2026,
  competitions: [{ id: 5, databaseId: 32, onlyMine: false, stages: [], fixtures: games }],
  playerMatches: [],
  squads: [
    {
      date: '2026-08-20',
      home: ME,
      away: 2,
      homeSquad: [],
      awaySquad: [],
      homeTeam: team(0.8, 60),
      awayTeam: team(1.4, 40),
    },
    {
      date: '2026-08-27',
      home: 3,
      away: ME,
      homeSquad: [],
      awaySquad: [],
      homeTeam: team(0.5, 45),
      awayTeam: team(2.1, 55),
    },
  ],
}

describe('match analysis', () => {
  const list = analysisGames([file], DEFAULT_CONFIG, [])

  it('reads every game from your side', () => {
    expect(list.map((g) => [g.date, g.home, g.gf, g.ga, g.result])).toEqual([
      ['2026-09-03', true, 0, 0, 'D'],
      ['2026-08-27', false, 1, 2, 'L'],
      ['2026-08-20', true, 2, 1, 'W'],
    ])
    expect(record(list)).toEqual({ played: 3, won: 1, drawn: 1, lost: 1, gf: 3, ga: 3 })
  })

  it('groups games by how the score went', () => {
    const s = Object.fromEntries(gameState(list).map((g) => [g.label, g.games.map((x) => x.date)]))
    expect(s['Scored first']).toEqual(['2026-08-27'])
    expect(s['Conceded first']).toEqual(['2026-08-20'])
    expect(s['Goalless']).toEqual(['2026-09-03'])
    expect(s['Points dropped from a lead']).toEqual(['2026-08-27'])
    expect(s['Points won from behind']).toEqual(['2026-08-20'])
    expect(s['Ahead at half-time']).toEqual(['2026-08-27'])
    expect(s['Behind at half-time']).toEqual(['2026-08-20'])
  })

  it('puts goals in 15-minute blocks, added time in its half', () => {
    const t = goalTiming(list)
    expect(t.for).toEqual([0, 1, 0, 1, 0, 1, 0])
    expect(t.against).toEqual([1, 0, 0, 0, 1, 1, 0])
  })

  it('sets results against xG', () => {
    const x = xgVsResult(list)
    const by = Object.fromEntries(x.groups.map((g) => [g.label, g.games.length]))
    expect(by['Won with less xG']).toBe(1)
    expect(by['Lost with more xG']).toBe(1)
    expect(x.goals).toBe(3)
    expect(x.xg).toBeCloseTo(2.9)
  })

  it('splits home and away', () => {
    const s = Object.fromEntries(splits(list).map((g) => [g.label, g.games.length]))
    expect(s.Home).toBe(2)
    expect(s.Away).toBe(1)
    expect(s.League).toBe(3)
  })
})
