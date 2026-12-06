/**
 * "Find similar": how close a player is to another, 0–100 (100: the same).
 * - Attributes: the role's key attributes (counting double) and its secondary ones; each point
 *   of average difference costs 10, and each point of role rating apart (0–100) half a point.
 * - Performances: a stat profile's figures as percentiles; the average gap between the two
 *   players' percentiles is taken off 100.
 */
import type { AttributeValue } from '../import/types'
import { attrNumber } from '../lib/attributes'
import type { RoleDef } from '../data/roles'

export function attributeSimilarity(
  target: Record<string, AttributeValue>,
  other: Record<string, AttributeValue>,
  role: Pick<RoleDef, 'key' | 'preferred'>,
  ratings?: { target: number | null; other: number | null },
): number | null {
  let gap = 0
  let weight = 0
  const add = (name: string, w: number) => {
    const a = attrNumber(target[name])
    const b = attrNumber(other[name])
    if (a === null || b === null) return
    gap += w * Math.abs(a - b)
    weight += w
  }
  for (const a of role.key) add(a, 2)
  for (const a of role.preferred) if (!role.key.includes(a)) add(a, 1)
  if (!weight) return null
  const rating =
    ratings?.target != null && ratings.other != null
      ? Math.abs(ratings.target - ratings.other) / 2
      : 0
  return Math.max(0, Math.round(100 - (gap / weight) * 10 - rating))
}

export function performanceSimilarity(
  target: { key: string; pct: number | null }[],
  other: { key: string; pct: number | null }[],
): number | null {
  const theirs = new Map(other.map((p) => [p.key, p.pct]))
  let sum = 0
  let n = 0
  for (const p of target) {
    const q = theirs.get(p.key)
    if (p.pct === null || q == null) continue
    sum += Math.abs(p.pct - q)
    n++
  }
  // At least half the figures in common
  if (!n || n < target.filter((p) => p.pct !== null).length / 2) return null
  return Math.max(0, Math.round(100 - sum / n))
}
