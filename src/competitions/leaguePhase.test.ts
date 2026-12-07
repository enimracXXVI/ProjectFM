import { describe, expect, it } from 'vitest'
import { leaguePhaseTable } from './league'
import type { Fixture } from './types'

const names: Record<number, string> = { 1: 'Ajax', 2: 'Benfica', 3: 'Celtic', 4: 'Dortmund' }
const game = (md: number, home: number, away: number, hg: number | null, ag: number | null) =>
  ({
    roundIndex: md - 1,
    date: `2026-09-${10 + md}`,
    home,
    away,
    homeName: names[home],
    homeShort: names[home],
    awayName: names[away],
    awayShort: names[away],
    hg,
    ag,
    played: hg !== null,
  }) as Fixture

const order = (fx: Fixture[], reports = []) => leaguePhaseTable(fx, reports).map((r) => r.short)

describe('leaguePhaseTable', () => {
  it('uses away goals, not head-to-head', () => {
    // Benfica beat Ajax, but Ajax scored more away; both 3 pts, GD 0, GF 2
    const fx = [game(1, 1, 2, 0, 1), game(2, 3, 1, 1, 2), game(1, 2, 4, 1, 2), game(2, 3, 4, 0, 0)]
    expect(order(fx).slice(0, 3)).toEqual(['Dortmund', 'Ajax', 'Benfica'])
  })

  it('splits by opponents only once every game is played, and by cards last', () => {
    // Ajax and Benfica: same record, both drew away; opponents level; Benfica fewer cards
    const fx = [game(1, 3, 1, 1, 1), game(1, 4, 2, 1, 1), game(2, 3, 4, 0, 0), game(2, 1, 2, 0, 0)]
    const cards = (y: number) => [{ yellow: y, red: 0 }]
    const reports = [
      { date: '2026-09-11', home: 3, away: 1, homePlayers: cards(0), awayPlayers: cards(1) },
      { date: '2026-09-11', home: 4, away: 2, homePlayers: cards(0), awayPlayers: cards(0) },
      { date: '2026-09-12', home: 1, away: 2, homePlayers: cards(1), awayPlayers: cards(0) },
      { date: '2026-09-12', home: 3, away: 4, homePlayers: cards(0), awayPlayers: cards(0) },
    ]
    expect(order(fx, reports as never).slice(0, 2)).toEqual(['Benfica', 'Ajax'])
    // A game still to play: no cards step, by name
    const open = [...fx.slice(0, 3), game(2, 1, 2, null, null)]
    expect(order(open, reports as never).filter((n) => n < 'C')).toEqual(['Ajax', 'Benfica'])
  })
})
