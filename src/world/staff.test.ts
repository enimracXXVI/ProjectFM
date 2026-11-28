import { describe, expect, it } from 'vitest'
import { worldStaffPeople, type WorldStaffFile } from './staff'

const file: WorldStaffFile = {
  version: 1,
  gameDate: '2027-03-21',
  attrs: ['attacking', 'working_with_youngsters', 'determination'],
  personality: ['ambition', 'loyalty'],
  rows: [
    [45, 'Paolo Maldini', 58, null, null, null, 'f', [24, 14, 94], [20, 20], null, null, 0],
    [1137, 'Coach A', 40, null, 2, 'Fiorentina', 'e', [85, 0, 50], null, '2028-06-30', 1000, 1],
  ],
}

describe('worldStaffPeople', () => {
  it('scales the save values to 1–20 and names the job', () => {
    const [free, coach] = worldStaffPeople(file)
    expect(free.status).toBe('free')
    expect(free.attributes).toEqual({
      Attacking: 4,
      'Working With Youngsters': 14,
      Determination: 18,
    })
    expect(coach.job).toBe('Coach')
    expect(coach.mine).toBe(true)
    // A 0 is "no value", not a rating
    expect(coach.attributes['Working With Youngsters']).toBeUndefined()
    expect(coach.attributes.Attacking).toBe(17)
  })

  it("uses the user's own job names first", () => {
    const [, coach] = worldStaffPeople(file, { '2': 'First Team Coach' })
    expect(coach.job).toBe('First Team Coach')
  })
})
