import type { PlayerRow } from '../data/db'
import { attrNumber } from '../lib/attributes'
import type { PositionCode, TacticSlot } from './types'

export const SET_PIECES = ['Corners', 'Free Kick Taking']
export const attr = (p: PlayerRow, name: string) => attrNumber(p.attributes[name])
export const mean = (players: PlayerRow[], names: string[]) => {
  const v = players
    .flatMap((p) => names.map((n) => attr(p, n)))
    .filter((x): x is number => x !== null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}
export const r1 = (x: number) => Math.round(x * 10) / 10

export const CB: PositionCode[] = ['DC']
export const FB: PositionCode[] = ['DL', 'DR', 'WBL', 'WBR']
export const DEF: PositionCode[] = [...CB, ...FB]
export const MID: PositionCode[] = ['DM', 'MC', 'AMC']
export const WIDE: PositionCode[] = ['ML', 'MR', 'AML', 'AMR', 'WBL', 'WBR']
export const FRONT: PositionCode[] = ['AML', 'AMC', 'AMR', 'ST']
export const OUTFIELD: PositionCode[] = [...DEF, 'DM', 'ML', 'MC', 'MR', ...FRONT]
export const LEFT: PositionCode[] = ['DL', 'WBL', 'ML', 'AML']
export const RIGHT: PositionCode[] = ['DR', 'WBR', 'MR', 'AMR']

export interface XiContext {
  /** Players at these in-possession positions. */
  at: (positions: PositionCode[]) => PlayerRow[]
  /** All XI players with their slot. */
  xi: { p: PlayerRow; slot: TacticSlot; index: number }[]
}

export function xiContext(slots: TacticSlot[], squad: PlayerRow[]): XiContext {
  const xi = slots.flatMap((slot, index) => {
    const p = squad.find((x) => x.id === slot.player)
    return p ? [{ p, slot, index }] : []
  })
  return {
    xi,
    at: (positions) =>
      xi.filter((x) => x.slot.position && positions.includes(x.slot.position)).map((x) => x.p),
  }
}
