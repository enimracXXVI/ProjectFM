import { ATTRIBUTE_GROUPS } from '../import/fields'
import type { AttributeValue } from '../import/types'
import type { RoleDef } from '../data/roles'
import { attrNumber, scoreBarColor } from './attributes'
import { ATTRIBUTE_INFO, HIDDEN_NAMES } from '../data/attributeInfo'

/** The attributes FM shows on a player's screen (not CA, PA or hidden ones). */
const VISIBLE = new Set(Object.keys(ATTRIBUTE_INFO))

/**
 * Role fit: how well a player suits a role, 0–100.
 *
 * Two averages, mixed in a fixed share, so every role is measured the same way whatever the
 * number of attributes it lists:
 * - the role's attributes: key × the key factor, preferred × the preferred factor;
 * - every other attribute, by importance tier (general quality in the match engine),
 *   counting `otherShare` of the score (15%).
 * Scaled so that a player with 1 everywhere scores 0 and 20 everywhere scores 100.
 * Attributes the player has no value for are left out of the averages.
 */

export interface Tier {
  name: string
  weight: number
  attributes: string[]
}

export interface RoleWeights {
  /** Importance tiers for outfield roles; attributes in no tier use `defaultWeight`. */
  outfield: Tier[]
  /** Importance tiers for goalkeeper roles. */
  goalkeeper: Tier[]
  defaultWeight: number
  key: number
  preferred: number
  /** Share of the score from the attributes the role does not list (0–1). */
  otherShare: number
}

/** Starting point only (not from FM); every number is editable in Settings → Role weights. */
export const DEFAULT_ROLE_WEIGHTS: RoleWeights = {
  outfield: [
    {
      name: 'Very high',
      weight: 5,
      attributes: ['Acceleration', 'Pace'],
    },
    {
      name: 'High',
      weight: 3,
      attributes: [
        'Agility',
        'Anticipation',
        'Balance',
        'Concentration',
        'Decisions',
        'Finishing',
        'Jumping Reach',
      ],
    },
    {
      name: 'Medium',
      weight: 2,
      attributes: [
        'Composure',
        'Determination',
        'Dribbling',
        'First Touch',
        'Passing',
        'Stamina',
        'Strength',
        'Technique',
        'Vision',
        'Work Rate',
      ],
    },
  ],
  goalkeeper: [
    {
      name: 'High',
      weight: 3,
      attributes: ['Aerial Reach', 'Agility', 'Handling', 'Positioning', 'Reflexes'],
    },
    {
      name: 'Medium',
      weight: 2,
      attributes: [
        'Anticipation',
        'Command Of Area',
        'Concentration',
        'Decisions',
        'Kicking',
        'One On Ones',
      ],
    },
  ],
  defaultWeight: 1,
  key: 2,
  preferred: 1.25,
  otherShare: 0.15,
}

const GK_ONLY = new Set<string>(ATTRIBUTE_GROUPS.Goalkeeping)
const OUTFIELD_ONLY = new Set<string>([
  'Corners',
  'Crossing',
  'Dribbling',
  'Finishing',
  'Heading',
  'Long Shots',
  'Long Throws',
  'Marking',
  'Penalty Taking',
  'Tackling',
])

const isGoalkeeperRole = (role: RoleDef) => role.positions.includes('GK')

/**
 * Overall, 0–100: how good a player is in general from the attributes you can see, whatever
 * the role: every visible attribute by importance tier (Settings › Role weights). Keepers on
 * keeper attributes, outfielders on outfield ones; CA, PA and hidden attributes never count.
 */
export function overallScore(
  attributes: Record<string, AttributeValue>,
  positions: string | null | undefined,
  weights: RoleWeights,
): number | null {
  const gk = parsePositions(positions).includes('GK')
  const tiers = gk ? weights.goalkeeper : weights.outfield
  const tierOf = new Map(tiers.flatMap((t) => t.attributes.map((a) => [a, t.weight] as const)))
  let sum = 0
  let total = 0
  let n = 0
  for (const [name, value] of Object.entries(attributes)) {
    if (HIDDEN_NAMES.has(name) || !VISIBLE.has(name)) continue
    if (gk ? OUTFIELD_ONLY.has(name) : GK_ONLY.has(name)) continue
    const v = attrNumber(value)
    if (v === null) continue
    const w = tierOf.get(name) ?? weights.defaultWeight
    sum += w * v
    total += w
    n++
  }
  // Too few attributes known (a scouting report with most hidden) to say
  if (n < 10 || !total) return null
  return Math.round(((sum / total - 1) / 19) * 100)
}

/**
 * Score 0–100 for one player in one role, or null when the player has too few of the
 * role's attributes to judge (fewer than half of its key attributes).
 */
export function roleScore(
  attributes: Record<string, AttributeValue>,
  role: RoleDef,
  weights: RoleWeights,
): number | null {
  const gk = isGoalkeeperRole(role)
  const tiers = gk ? weights.goalkeeper : weights.outfield
  const tierOf = new Map(tiers.flatMap((t) => t.attributes.map((a) => [a, t.weight] as const)))
  const key = new Set(role.key)
  const preferred = new Set(role.preferred)

  // A role with no key or preferred attributes (an older FM role) has nothing to rate on
  if (!role.key.length && !role.preferred.length) return null
  const knownKeys = role.key.filter((a) => attrNumber(attributes[a]) !== null).length
  if (role.key.length && knownKeys < role.key.length / 2) return null

  // The role's attributes, and the rest by importance tier
  let roleSum = 0
  let roleTotal = 0
  let otherSum = 0
  let otherTotal = 0
  for (const [name, value] of Object.entries(attributes)) {
    // Keepers are judged without outfield-only skills and vice versa
    if (gk ? OUTFIELD_ONLY.has(name) : GK_ONLY.has(name)) continue
    const v = attrNumber(value)
    if (v === null) continue
    if (key.has(name) || preferred.has(name)) {
      const w = key.has(name) ? weights.key : weights.preferred
      roleSum += w * v
      roleTotal += w
    } else {
      const w = tierOf.get(name) ?? weights.defaultWeight
      otherSum += w * v
      otherTotal += w
    }
  }
  if (!roleTotal) return null
  const share = otherTotal ? Math.min(1, Math.max(0, weights.otherShare ?? 0.15)) : 0
  const avg = (1 - share) * (roleSum / roleTotal) + share * (otherTotal ? otherSum / otherTotal : 0)
  return Math.round(((avg - 1) / 19) * 100)
}

/** Expands FM position text: "D/WB (RL), M/AM (R)" → D (R), D (L), WB (R), WB (L), M (R), AM (R). */
export function parsePositions(text: string | null | undefined): string[] {
  if (!text) return []
  const out: string[] = []
  for (const part of text.split(/,\s*/)) {
    const m = part.trim().match(/^([A-Z/]+)(?:\s*\(([RLC]+)\))?$/)
    if (!m) continue
    const bases = m[1].split('/')
    const sides = m[2] ? m[2].split('') : ['']
    for (const b of bases) {
      for (const s of sides) out.push(s ? `${b} (${s})` : b)
    }
  }
  return [...new Set(out)]
}

export interface RoleFit {
  role: RoleDef
  score: number
  /** The player can play one of the role's positions. */
  natural: boolean
}

/** Scores for every role (best first). */
export function allRoleFits(
  attributes: Record<string, AttributeValue>,
  positions: string | null | undefined,
  roles: RoleDef[],
  weights: RoleWeights,
): RoleFit[] {
  const mine = new Set(parsePositions(positions))
  return roles
    .map((role) => ({
      role,
      score: roleScore(attributes, role, weights),
      natural: role.positions.some((p) => mine.has(p)),
    }))
    .filter((f): f is RoleFit => f.score !== null)
    .sort((a, b) => b.score - a.score)
}

/** Colour for a 0–100 role fit: same colours as attributes (score 0–100 = 1–20). */
export const scoreColor = scoreBarColor
