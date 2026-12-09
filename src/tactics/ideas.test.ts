import { describe, expect, it } from 'vitest'
import { ATTRIBUTE_INFO } from '../data/attributeInfo'
import { DEFAULT_GAME_IDEAS, fixIdeaNames } from './ideas'

describe('game ideas', () => {
  it('only use attribute names the player data has', () => {
    const names = DEFAULT_GAME_IDEAS.flatMap((i) => i.needs.flatMap((n) => n.attributes))
    expect(names.filter((a) => !(a in ATTRIBUTE_INFO))).toEqual([])
  })

  it('converts the old Teamwork name in saved ideas', () => {
    const saved = [
      {
        ...DEFAULT_GAME_IDEAS[0],
        needs: [{ lines: [], attributes: ['Teamwork', 'Pace'], why: '' }],
      },
    ]
    expect(fixIdeaNames(saved)[0].needs[0].attributes).toEqual(['Team Work', 'Pace'])
  })
})
