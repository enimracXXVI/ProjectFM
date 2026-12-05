import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BENCHMARKS,
  beyond,
  lineFor,
  meets,
  positionCode,
  profileGroup,
  quantile,
  topLeagueIds,
  topLeagueStats,
  versus,
  worldBenchmarks,
} from './benchmarks'
import type { SeasonStatsFile } from './stats'
import { WORLD_POSITIONS, type WorldRow } from './world'

const fields = ['minutes', 'goals', 'pressures_attempted', 'rated_appearances', 'average_rating']
const kinds = ['overall', 'league', 'cup', 'continental']
/** A world row for a player rated 20 in the given positions. */
const row = (id: number, ...pos: string[]) => {
  const r = new Array(25).fill(null) as unknown as WorldRow
  r[0] = id
  r[24] = WORLD_POSITIONS.map((p) => (pos.includes(p) ? 20 : 5))
  return r
}

describe('benchmarks', () => {
  it('reads profile positions as codes and picks the group most are in', () => {
    expect(positionCode('D (C)')).toBe('DC')
    expect(positionCode('WB (L)')).toBe('WBL')
    expect(positionCode('ST (C)')).toBe('ST')
    expect(positionCode('GK')).toBe('GK')
    const groups = DEFAULT_BENCHMARKS.groups
    const p = { id: 'x', name: 'x', kind: 'role' as const, metrics: [] }
    expect(profileGroup({ ...p, positions: ['WB (L)', 'D (R)'] }, groups)?.id).toBe('wd')
    expect(profileGroup({ ...p, positions: ['M (L)', 'AM (R)'] }, groups)?.id).toBe('w')
    expect(profileGroup({ ...p, positions: ['ST (C)'], group: 'am' }, groups)?.id).toBe('am')
  })

  it('takes percentiles between neighbours, as Excel does', () => {
    expect(quantile([1, 2, 3, 4, 5], 50)).toBe(3)
    expect(quantile([1, 2, 3, 4, 5], 80)).toBeCloseTo(4.2)
    expect(quantile([], 50)).toBeNull()
  })

  it('counts league games in the top leagues only, adding up a move between two', () => {
    const file: SeasonStatsFile = {
      kinds,
      fields,
      rows: [
        [1, 1, 1200, 6, 0, 30, 7],
        [2, 1, 1500, 2, 0, 20, 7],
      ],
      league: { '1': 32 },
      split: [
        [2, 11, 600, 1, 0, 10, 6],
        [2, 99, 900, 1, 0, 10, 8],
      ],
    }
    const out = topLeagueStats(file, [32, 11])
    expect(out.get(1)?.minutes).toBe(1200)
    // 600 in a top league; the 900 elsewhere do not count
    expect(out.get(2)?.minutes).toBe(600)
  })

  it('pools seasons by group, leaving out players short of minutes and figures not kept', () => {
    const file: SeasonStatsFile = {
      kinds,
      fields,
      rows: [
        [1, 1, 1800, 10, 0, 20, 7],
        [2, 1, 1800, 20, 0, 20, 7],
        [3, 1, 500, 30, 0, 6, 7],
        [4, 1, 1800, 0, 0, 20, 7],
      ],
      league: { '1': 32, '2': 32, '3': 32, '4': 32 },
    }
    const rows = [row(1, 'ST'), row(2, 'ST', 'AMC'), row(3, 'ST'), row(4, 'DC')]
    const r = worldBenchmarks([{ season: 2026, file, top: [32] }], rows, DEFAULT_BENCHMARKS)
    expect(r.samples.st).toBe(2)
    expect(r.samples.am).toBe(1)
    expect(r.samples.cb).toBe(1)
    expect(r.lines.st['goals/90'].p50).toBeCloseTo(0.75)
    // Pressures are 0 for everyone that season: not kept, so no line
    expect(r.lines.st['pressures_attempted/90']).toBeUndefined()
    expect(r.seasons).toEqual([2026])
    const none = worldBenchmarks([{ season: 2026, file, top: undefined }], rows, DEFAULT_BENCHMARKS)
    expect(none.skipped[0].season).toBe(2026)
  })

  it('reads lines from the source picked, elite the right way round', () => {
    const world = {
      lines: { st: { 'possession_lost/90': { p20: 4, p50: 6, p80: 8 } } },
      samples: {},
      seasons: [],
      skipped: [],
    }
    const pdf = DEFAULT_BENCHMARKS
    expect(lineFor(pdf, null, 'st', 'goals/90', false)).toEqual({ avg: 0.46, elite: 0.57 })
    const w = { ...pdf, source: 'world' as const }
    expect(lineFor(w, world, 'st', 'possession_lost/90', true)).toEqual({ avg: 6, elite: 4 })
    expect(lineFor(w, world, 'st', 'goals/90', false)).toBeNull()
  })

  it('measures how far beyond a line, and whether a target is met', () => {
    const line = { avg: 0.46, elite: 0.57 }
    expect(beyond(0.8664, 0.57, false)).toBe(52)
    expect(beyond(4, 5, true)).toBe(20)
    expect(versus(0.5, line, 'avg', false)).toEqual({ pct: 9, against: 'avg' })
    expect(versus(0.5, line, undefined, false)?.against).toBe('elite')
    expect(meets(0.5, line, 'avg', false)).toBe(true)
    expect(meets(0.5, line, 'elite', false)).toBe(false)
    expect(meets(4, { avg: 6, elite: 5 }, 'elite', true)).toBe(true)
  })

  it('takes the strongest leagues by level, not the made-up nation groups', () => {
    const leagues = {
      '1': { level: 70 },
      '2': { level: 90 },
      '3': { level: 99, notInSave: true },
      '4': { level: null },
      '5': { level: 80 },
    }
    expect(topLeagueIds(leagues, 2)).toEqual([2, 5])
  })
})
