import { parsePositionRatings } from './attributes'
import { parsePositions } from './roleFit'
import type { PlayerRow } from '../data/db'

/** FM position codes as the save's position ratings name them, in Squad's sort order. */
export const DEFAULT_POSITION_ORDER = [
  'GK',
  'SW',
  'DR',
  'DC',
  'DL',
  'WBR',
  'DM',
  'WBL',
  'MR',
  'MC',
  'ML',
  'AMR',
  'AMC',
  'AML',
  'ST',
]

/** "D (R)" → "DR", "ST (C)" → "ST", "GK" → "GK". */
function code(position: string): string {
  const m = position.match(/^([A-Z]+)(?: \(([RLC])\))?$/)
  if (!m) return position
  return m[1] === 'ST' ? 'ST' : m[1] + (m[2] ?? '')
}

/**
 * The position a player sorts under: his best FM position rating, the earlier one in `order`
 * on a tie. Without ratings, the earliest of the positions FM lists for him.
 * Returns its index in `order` (order.length when none is known).
 */
export function positionRank(p: PlayerRow, order: string[]): number {
  const ratings = parsePositionRatings(p.extra['Reader positions'])
  const rated = order.filter((pos) => ratings[pos] !== undefined)
  if (rated.length) {
    const best = Math.max(...rated.map((pos) => ratings[pos]))
    return order.indexOf(rated.find((pos) => ratings[pos] === best)!)
  }
  const listed = parsePositions(p.positions).map((pos) => order.indexOf(code(pos)))
  const known = listed.filter((i) => i >= 0)
  return known.length ? Math.min(...known) : order.length
}

/** "DR" → "D (R)", "ST" → "ST (C)", "AMC" → "AM (C)", "GK" → "GK"; FM text stays as it is. */
export function positionText(code: string): string {
  if (code.includes('(')) return code
  if (code === 'ST') return 'ST (C)'
  const m = code.match(/^(WB|AM|D|M)([RLC])$/)
  return m ? `${m[1]} (${m[2]})` : code
}

/** "AM (L)" → "AML", "ST (C)" → "ST", "D (C)" → "DC", "GK" → "GK" (the codes of the filters). */
export function positionCode(text: string): string {
  const m = text.match(/^([A-Z]+)\s*\(([RLC])\)$/)
  if (!m) return text
  return m[1] === 'ST' ? 'ST' : m[1] + m[2]
}
