import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../data/config'
import {
  focusOf,
  ipTrainingRole,
  oopTrainingRole,
  restDaysLeft,
  trainingFields,
} from './individual'
import { focusesForRoles } from './focus'

const roles = DEFAULT_CONFIG.roles

describe('individual training', () => {
  it('takes the roles set in the app, and ignores role numbers from older imports', () => {
    expect(ipTrainingRole('role:tf', roles)?.role?.name).toBe('Target Forward')
    expect(ipTrainingRole('playing', roles)).toMatchObject({ role: null, playing: true })
    expect(ipTrainingRole(String(0x1c89), roles)).toBeNull()
    expect(oopTrainingRole('none', roles)?.none).toBe(true)
    expect(oopTrainingRole('role:ccb', roles)?.role?.name).toBe('Covering Centre-Back')
    expect(oopTrainingRole('-26', roles)).toBeNull()
  })

  it('does not take the roles from the save', () => {
    const f = trainingFields({ ipRole: 0x1938, oopRole: -21, focus: 18 }, '2026-12-19')
    expect(f['Training role (IP)']).toBeUndefined()
    expect(f['Training role (OOP)']).toBeUndefined()
  })

  it('only keeps the game date from the save (focus, intensity and rest are set in the app)', () => {
    const f = trainingFields(
      { ipRole: 0x1938, oopRole: -21, focus: 18, intensity: 'auto', restUntil: '2026-12-22' },
      '2026-12-19',
    )
    expect(f).toEqual({ 'Training as of': '2026-12-19' })
    expect(focusOf('18', DEFAULT_CONFIG.trainingFocuses)?.name).toBe('Containment')
    expect(focusOf('', DEFAULT_CONFIG.trainingFocuses)).toBeNull()
    // Two days without pitch or gym work set on 19 Dec: back on 22 Dec
    expect(restDaysLeft('2026-12-22', '2026-12-19')).toBe(2)
    expect(restDaysLeft('', '2026-12-19')).toBeNull()
  })
})

describe('which focus for the role he trains', () => {
  it('puts the focus for his weakest key attributes first', () => {
    const focuses = DEFAULT_CONFIG.trainingFocuses.filter((f) => f.who !== 'goalkeeper')
    const role = { key: ['Acceleration', 'Pace', 'Stamina'], preferred: ['Agility'] }
    const values: Record<string, number> = { Acceleration: 9, Pace: 10, Stamina: 16, Agility: 8 }
    const list = focusesForRoles(focuses, [role], (a) => values[a] ?? null)
    expect(list[0].focus.name).toBe('Quickness') // key Acc 9 and Pace 10
    expect(list[0].key.map((k) => k.attribute)).toEqual(['Acceleration', 'Pace'])
    expect(list.find((x) => x.focus.name === 'Agility and Balance')?.preferred).toEqual([
      { attribute: 'Agility', value: 8 },
    ])
    expect(list.at(-1)?.gain).toBe(0)
  })

  it('does not let an out-of-possession preferred attribute outweigh the in-possession job', () => {
    const focuses = [
      { code: 1, name: 'Marking', who: 'all' as const, attributes: ['Marking'] },
      {
        code: 2,
        name: 'Attacking Movement',
        who: 'all' as const,
        attributes: ['Off The Ball', 'Anticipation'],
      },
    ]
    const striker = { phase: 'ip' as const, key: ['Off The Ball', 'Anticipation'], preferred: [] }
    const pressing = { phase: 'oop' as const, key: [], preferred: ['Marking'] }
    const values: Record<string, number> = { Marking: 4, 'Off The Ball': 13, Anticipation: 13 }
    const list = focusesForRoles(focuses, [striker, pressing], (a) => values[a] ?? null)
    expect(list[0].focus.name).toBe('Attacking Movement')
  })
})
