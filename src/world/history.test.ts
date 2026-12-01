import { describe, expect, it } from 'vitest'
import { historyOffset } from './history'

describe('historyOffset', () => {
  it('lines the latest year up with the season just finished', () => {
    expect(historyOffset(2026, 2027)).toBe(0)
    expect(historyOffset(2027, 2027)).toBe(-1)
    expect(historyOffset(2024, 2027)).toBeNull()
    expect(historyOffset(null, 2027)).toBeNull()
  })
})
