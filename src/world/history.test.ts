import { describe, expect, it } from 'vitest'
import { historyOffset } from './history'

describe('historyOffset', () => {
  it('lines the latest year up with the season just finished', () => {
    // Brescianini's save: one player already has a 2027 line, 89 have 2026
    expect(historyOffset({ '2027': { mine: 1 }, '2026': { mine: 89 } }, 2027)).toBe(0)
    expect(historyOffset({ '2027': { mine: 89 }, '2026': { mine: 80 } }, 2027)).toBe(-1)
    expect(historyOffset({ '2024': { mine: 5 } }, 2027)).toBeNull()
    expect(historyOffset({}, 2027)).toBeNull()
  })
})
