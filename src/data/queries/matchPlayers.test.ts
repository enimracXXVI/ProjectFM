import { describe, expect, it } from 'vitest'
import { matchPlayers } from './saveImport'

const row = (id: string, fm_uid: number | null, name: string) => ({ id, fm_uid, name })

describe('matchPlayers', () => {
  it('never pairs two imported players with one stored row', () => {
    const existing = [row('a', 1, 'Marco Rossi'), row('b', null, 'Luca Bianchi')]
    const players = [
      { fm_uid: 1, name: 'Marco Rossi' },
      { fm_uid: 1, name: 'Marco Rossi' }, // listed twice by the save
      { fm_uid: 9, name: 'Marco Rossi' }, // a newgen with the same name
      { fm_uid: 5, name: 'Luca Bianchi' }, // stored without a Unique ID: pairs by name
      { fm_uid: 6, name: 'Luca Bianchi' }, // same name again: a new player
    ]
    const out = matchPlayers(players, existing)
    expect(out.map((m) => [m.incoming.fm_uid, m.match?.id ?? null])).toEqual([
      [1, 'a'],
      [9, null],
      [5, 'b'],
      [6, null],
    ])
  })
})
