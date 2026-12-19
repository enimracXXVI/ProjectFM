import { describe, expect, it } from 'vitest'
import { caBase, caChoices, caOfRows, importMarks, latestSeason, type CaHistory } from './caHistory'

const history: CaHistory = {
  version: 1,
  seasons: { '2025': { '1': 120 }, '2026': { '1': 130, '2': 90 }, '2027': { '1': 141 } },
  at: { '2025': '2026-06-30', '2026': '2027-06-30', '2027': '2027-09-04' },
  first: { '2027': { '1': 133 } },
  firstAt: { '2027': '2027-07-01' },
}

describe('CA history', () => {
  it('offers the start of this season, then the end of earlier ones', () => {
    expect(latestSeason(history)).toBe(2027)
    expect(caChoices(history, 2027).map((c) => c.value)).toEqual(['start', '2026', '2025'])
  })
  it('compares with the end of last season by default', () => {
    const base = caBase(history, 2027)!
    expect(base).toMatchObject({ season: 2026, start: false, at: '2027-06-30' })
    expect(base.ca.get(1)).toBe(130)
  })
  it('takes the start of this season or an older season when picked', () => {
    expect(caBase(history, 2027, 'start')).toMatchObject({ season: 2027, start: true })
    expect(caBase(history, 2027, 'start')!.ca.get(1)).toBe(133)
    expect(caBase(history, 2027, '2025')!.ca.get(1)).toBe(120)
    expect(caBase(history, 2027, '2030')!.season).toBe(2026)
  })
  it('with one season stored: its start', () => {
    const one: CaHistory = {
      version: 1,
      seasons: { '2027': { '1': 141 } },
      at: { '2027': '2027-09-04' },
      first: { '2027': { '1': 133 } },
      firstAt: { '2027': '2027-07-01' },
    }
    expect(caBase(one, 2027)).toMatchObject({ season: 2027, start: true })
    expect(caBase({ ...one, first: {} }, 2027)).toBeNull()
  })
  it('reads CA from world rows, skipping unknown', () => {
    expect(
      caOfRows([
        [5, 'A', 20, 0, 0, 0, 0, 0, 0, 133],
        [6, 'B', 20, 0, 0, 0, 0, 0, 0, null],
      ]),
    ).toEqual({ '5': 133 })
  })
})

describe('import marks', () => {
  it('lists each import with its highest player ID, newest first', () => {
    const h: CaHistory = {
      version: 1,
      seasons: { '2027': { '5': 50, '2002000300': 40 } },
      at: { '2027': '2028-01-28' },
      first: { '2027': { '5': 50, '2002000100': 40 } },
      firstAt: { '2027': '2027-07-01' },
      marks: { '2027-12-01': 2002000200 },
    }
    expect(importMarks(h)).toEqual([
      { date: '2028-01-28', maxId: 2002000300 },
      { date: '2027-12-01', maxId: 2002000200 },
      { date: '2027-07-01', maxId: 2002000100 },
    ])
    expect(importMarks(undefined)).toEqual([])
  })
})
