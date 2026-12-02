import { describe, expect, it } from 'vitest'
import { mergeSameLeagues, withLevels } from './leagues'
import type { WorldFile } from './world'

const row = (id: number, league: number) => {
  const r = new Array(32).fill(null)
  r[0] = id
  r[28] = league
  return r
}

describe('mergeSameLeagues', () => {
  it('makes two ids with the same name in one nation one league', () => {
    const file = {
      rows: [row(1, 10), row(2, 20), row(3, 20)],
      leagues: {
        '10': { name: null, nation: 5, clubs: 1, rep: 8000 },
        '20': { name: null, nation: 5, clubs: 17, rep: 7000 },
      },
    } as unknown as WorldFile
    const out = mergeSameLeagues(file, {
      '10': { name: 'Ligue 1', kind: 'league' },
      '20': { name: 'Ligue 1', kind: 'league' },
    })
    expect(out.rows.map((r) => r[28])).toEqual([20, 20, 20])
    expect(Object.keys(out.leagues!)).toEqual(['20'])
    expect(out.leagues!['20'].clubs).toBe(18)
  })
  it('merges a league set by hand (no nation) into the save’s league of that name', () => {
    const file = {
      rows: [row(1, -1), row(2, 20)],
      leagues: {
        '-1': { name: 'Ligue 1', clubs: 1, rep: 8800 },
        '20': { name: null, nation: 5, clubs: 17, rep: 6800 },
      },
    } as unknown as WorldFile
    const out = mergeSameLeagues(file, { '20': { name: 'Ligue 1', kind: 'league' } })
    expect(out.rows.map((r) => r[28])).toEqual([20, 20])
    // Named with the nation written in
    const named = mergeSameLeagues(
      {
        ...file,
        leagues: { ...file.leagues, '-1': { name: 'France – Ligue 1', clubs: 1, rep: 8800 } },
      },
      { '20': { name: 'Ligue 1', kind: 'league' } },
    )
    expect(named.rows.map((r) => r[28])).toEqual([20, 20])
    expect(Object.keys(out.leagues!)).toEqual(['20'])
  })
})

describe('withLevels', () => {
  const player = (id: number, club: number, league: number | null, ca: number, rep: number) => {
    const r = new Array(32).fill(null)
    r[0] = id
    r[9] = ca
    r[23] = club
    r[27] = rep
    r[28] = league
    return r
  }
  it('levels by squad strength (best players’ CA), mixed with reputation as set', () => {
    const file = {
      rows: [player(1, 7, 16, 160, 8000), player(2, 7, 16, 140, 8000), player(3, 8, 16, 100, 6000)],
      leagues: { '16': { name: 'Ligue 1', clubs: 2, rep: 7000 } },
    } as unknown as WorldFile
    const out = withLevels(file, { strength: 100, best: 16 })
    // Club 7: (160 + 140) / 2 / 2 = 75; club 8: 50; league 62.5 → 63
    expect(out.clubLevels).toEqual({ '7': 75, '8': 50 })
    expect(out.leagues!['16'].level).toBe(63)
    expect(withLevels(file, { strength: 0, best: 16 }).leagues!['16'].level).toBe(70)
  })
})
