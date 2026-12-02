import { describe, expect, it } from 'vitest'
import { mergeSameLeagues } from './leagues'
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
