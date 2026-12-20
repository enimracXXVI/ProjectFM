import { describe, expect, it } from 'vitest'
import { statsAtClub } from './whereNow'
import type { SeasonStatsFile } from '../../world/stats'

const file: SeasonStatsFile = {
  kinds: ['overall', 'league', 'cup', 'continental'],
  fields: ['starts', 'substitute_appearances', 'goals', 'assists'],
  rows: [
    [1, 0, 10, 2, 5, 3],
    [1, 1, 8, 2, 4, 2],
    [2, 0, 20, 4, 9, 6],
  ],
  league: { '1': 50 },
  split: [
    [2, 50, 6, 1, 2, 1],
    [2, 60, 10, 2, 5, 4],
  ],
  clubs: { '1:50': [700, 'Juventus'], '2:50': [100, 'Fiorentina'], '2:60': [800, 'Porto'] },
}

describe('statsAtClub', () => {
  it('counts every competition when he only played for his current club', () => {
    expect(statsAtClub(file, 1, 700)).toEqual({ apps: 12, goals: 5, assists: 3, scope: 'all' })
  })
  it('counts only the league line at his new club after a move this season', () => {
    expect(statsAtClub(file, 2, 800)).toEqual({ apps: 12, goals: 5, assists: 4, scope: 'league' })
  })
  it('gives nothing without a club or a known club per line', () => {
    expect(statsAtClub(file, 1, null)).toBeNull()
    expect(statsAtClub({ ...file, clubs: undefined }, 1, 700)).toBeNull()
  })
})
