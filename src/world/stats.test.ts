import { describe, expect, it } from 'vitest'
import { METRICS, formatMetric, metricValue, statsIndex, type SeasonStatsFile } from './stats'

const file: SeasonStatsFile = {
  kinds: ['overall', 'league', 'cup', 'continental'],
  fields: ['minutes', 'goals', 'shots', 'expected_goals', 'passes_attempted', 'passes_completed'],
  rows: [
    [7, 0, 900, 5, 20, 4.4, 400, 340],
    [7, 1, 450, 2, 10, 2.1, 200, 170],
  ],
}

describe('world season stats', () => {
  it('indexes a competition kind by Unique ID', () => {
    expect(statsIndex(file, 'league').get(7)?.goals).toBe(2)
    expect(statsIndex(file, 'cup').size).toBe(0)
  })

  it('works out per 90, shares and xG per shot', () => {
    const s = statsIndex(file, 'overall').get(7)
    expect(metricValue(s, 'goals/90')).toBe(0.5)
    expect(metricValue(s, 'pass_pct')).toBe(85)
    expect(formatMetric('pass_pct', 85)).toBe('85%')
    expect(metricValue(s, 'xg_per_shot')).toBeCloseTo(0.22)
    expect(metricValue(undefined, 'goals')).toBeNull()
  })

  it('lists every save figure', () => {
    expect(METRICS.some((m) => m.key === 'expected_assists/90')).toBe(true)
  })
})

describe('results and pass lengths (reader 48)', () => {
  it('works out win ratio and points per game from games won, drawn and lost', () => {
    const s = { games_won: 15, games_drawn: 7, games_lost: 7, minutes: 2400 }
    expect(metricValue(s, 'win_pct')).toBeCloseTo((15 / 29) * 100)
    expect(metricValue(s, 'points_per_game')).toBeCloseTo(52 / 29)
    expect(metricValue({ minutes: 90 }, 'win_pct')).toBeNull()
  })
  it('has no pass lengths for a line whose passes were not split', () => {
    const none = { minutes: 2827, passes_attempted: 1248, short_passes_attempted: 0 }
    expect(metricValue(none, 'short_passes_attempted/90')).toBeNull()
    expect(metricValue(none, 'switch_pct')).toBeNull()
    const split = {
      minutes: 1326,
      passes_attempted: 882,
      short_passes_attempted: 483,
      medium_passes_attempted: 335,
      long_passes_attempted: 64,
      long_passes_completed: 48,
      switches_attempted: 3,
      switches_completed: 2,
    }
    expect(metricValue(split, 'long_pass_pct')).toBeCloseTo(75)
    expect(metricValue(split, 'switches_attempted')).toBe(3)
  })
})
