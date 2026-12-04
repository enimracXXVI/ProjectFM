import { describe, expect, it } from 'vitest'
import { cupRounds, tieWinner } from './view'
import type { Fixture, SaveCompetition } from './types'

const fx = (o: Partial<Fixture>): Fixture =>
  ({
    stage: 1,
    round: null,
    roundIndex: 0,
    date: '2026-08-04',
    time: null,
    season: 2026,
    home: 1,
    homeName: 'A',
    homeShort: 'A',
    homeSlot: 0,
    away: 2,
    awayName: 'B',
    awayShort: 'B',
    awaySlot: 0,
    hg: null,
    ag: null,
    played: false,
    neutral: null,
    stadium: null,
    leg: null,
    ...o,
  }) as Fixture

describe('cupRounds', () => {
  it('puts both legs of a tie together, splits the paths and finds the league phase', () => {
    const fixtures: Fixture[] = [
      // Third qualifying round, Champions Path: two legs in two stages
      fx({ stage: 10, round: 149, phase: 0, home: 1, away: 2, hg: 2, ag: 0, played: true }),
      fx({
        stage: 11,
        round: 149,
        phase: 0,
        home: 2,
        away: 1,
        hg: 1,
        ag: 0,
        played: true,
        date: '2026-08-11',
      }),
      // League Path
      fx({ stage: 12, round: 149, phase: 1, home: 3, away: 4, hg: 0, ag: 1, played: true }),
      // League phase: 8 clubs, 3 matchdays, no round code
      ...[0, 1, 2].flatMap((md) =>
        [0, 2, 4, 6].map((k) =>
          fx({
            stage: 20,
            phase: 2,
            roundIndex: md,
            date: `2026-09-1${md}`,
            home: 10 + k,
            away: 10 + ((k + 1 + md * 2) % 8),
          }),
        ),
      ),
    ]
    const comp = {
      id: 1,
      databaseId: 1301394,
      onlyMine: false,
      stages: [],
      fixtures,
    } as SaveCompetition
    const rounds = cupRounds(comp, { '149': 'Third qualifying round' })
    expect(rounds.map((r) => r.name)).toEqual([
      'Third qualifying round · Champions Path',
      'Third qualifying round · League Path',
      'League phase',
    ])
    const tie = rounds[0].ties[0]
    expect(tie.legs).toHaveLength(2)
    expect(tie.agg).toEqual([2, 1])
    expect(tieWinner(tie)).toBe(1)
    expect(rounds[2].league).toHaveLength(12)
  })
})
