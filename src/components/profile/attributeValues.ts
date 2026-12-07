import { HIDDEN_NAMES } from '../../data/attributeInfo'
import type { AttributeValue } from '../../import/types'
import { attrColor, attrNumber, valueColor } from '../../lib/attributes'
import { type ProfileData } from './shared'

/** A value from the attributes, or a hidden value. */
export function valueOf(data: ProfileData, n: string): AttributeValue | undefined {
  if (data.attributes[n] !== undefined) return data.attributes[n]
  const h = data.hidden?.find((x) => x.label === n)?.value
  return h === null || h === undefined ? undefined : Number(h)
}
export const colorOf = (n: string, v: AttributeValue | undefined) =>
  HIDDEN_NAMES.has(n) ? valueColor(n, v) : attrColor(v)

export const diffOf = (data: ProfileData, n: string) => {
  const now = attrNumber(data.attributes[n])
  const before = data.previous ? attrNumber(data.previous[n]) : null
  return now !== null && before !== null ? now - before : 0
}
