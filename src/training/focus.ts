/**
 * FM's individual training focuses and the attributes each one works on, in FM's order.
 * Everything is editable in Settings > Training focuses.
 */
import focuses from './fm-focuses.json'
import { isGoalkeeper } from '../data/attributeInfo'

export type FocusWho = 'all' | 'outfield' | 'goalkeeper'

export interface TrainingFocus {
  /** FM's focus number. */
  code: number
  name: string
  /** Who FM offers it to. */
  who: FocusWho
  /** Attribute names, as in Settings > Attributes. */
  attributes: string[]
}

export const DEFAULT_TRAINING_FOCUSES = focuses as TrainingFocus[]

export const FOCUS_WHO: [FocusWho, string][] = [
  ['all', 'Everyone'],
  ['outfield', 'Outfield players'],
  ['goalkeeper', 'Goalkeepers'],
]

/** Where a player's chosen focus is kept (in the player's extra fields, untouched by imports). */
export const FOCUS_KEY = 'trainingFocus'

/** The focuses FM offers a player, in FM's order. */
export function focusesForPlayer(positions: string | null, list: TrainingFocus[]) {
  const gk = isGoalkeeper(positions)
  return list.filter((f) => f.who === 'all' || f.who === (gk ? 'goalkeeper' : 'outfield'))
}

/** Focuses that work on an attribute. */
export function focusesFor(attribute: string, list: TrainingFocus[]): TrainingFocus[] {
  return list.filter((f) => f.attributes.includes(attribute))
}

/** Lists saved before focuses had `who` (they had a group): fill it in from FM's list. */
export function withWho(list: (Omit<TrainingFocus, 'who'> & { who?: FocusWho })[]) {
  if (list.every((f) => f.who)) return list as TrainingFocus[]
  const order = DEFAULT_TRAINING_FOCUSES.map((f) => f.name)
  return list
    .map((f) => {
      const { category: _, ...rest } = f as typeof f & { category?: string }
      return {
        ...rest,
        who: f.who ?? DEFAULT_TRAINING_FOCUSES.find((d) => d.name === f.name)?.who ?? 'all',
      }
    })
    .sort((a, b) => (order.indexOf(a.name) + 1 || 99) - (order.indexOf(b.name) + 1 || 99))
}

/** How the focus suggestion weighs a role's attributes (Settings > Focus suggestion). */
export interface FocusWeights {
  /** Key attributes. */
  key: number
  /** Preferred attributes. */
  preferred: number
  /** Out-of-possession roles count this share of the in-possession weights. */
  oop: number
}

export const DEFAULT_FOCUS_WEIGHTS: FocusWeights = { key: 2, preferred: 1, oop: 0.5 }

/** What a focus does for the roles a player trains: their key and preferred attributes it works on. */
export interface FocusForRole {
  focus: TrainingFocus
  /**
   * Higher helps more: the room to grow (20 minus his value) of each role attribute the focus
   * works on, by the weights in Settings > Focus suggestion, averaged over all the attributes
   * the focus works on.
   */
  gain: number
  key: { attribute: string; value: number | null }[]
  preferred: { attribute: string; value: number | null }[]
}

/**
 * The focuses a player can take, ranked by how much they help the roles he trains (in and out of
 * possession together). Averaged rather than added up, so a focus whose attributes are mostly
 * weak role attributes beats one that also works on many he doesn't need. Attributes he has no
 * value for (masked, or not his kind) leave the average; focuses that help no role attribute come
 * last (gain 0).
 */
export function focusesForRoles(
  focuses: TrainingFocus[],
  roles: { key: string[]; preferred: string[]; phase?: 'ip' | 'oop' }[],
  value: (attribute: string) => number | null,
  weights: FocusWeights = DEFAULT_FOCUS_WEIGHTS,
): FocusForRole[] {
  // Weight of each role attribute; out-of-possession roles count less by default (a striker's
  // Marking must not outweigh his in-possession job). The highest weight wins.
  const weight = new Map<string, number>()
  for (const r of roles) {
    const phase = r.phase === 'oop' ? weights.oop : 1
    for (const [list, w] of [
      [r.preferred, weights.preferred],
      [r.key, weights.key],
    ] as const)
      for (const a of list) weight.set(a, Math.max(weight.get(a) ?? 0, w * phase))
  }
  const keys = new Set(roles.flatMap((r) => r.key))
  const preferredSet = new Set(roles.flatMap((r) => r.preferred).filter((a) => !keys.has(a)))
  const part = (f: TrainingFocus, list: Set<string>) =>
    f.attributes
      .filter((a) => list.has(a))
      .map((attribute) => ({ attribute, value: value(attribute) }))
      .sort((a, b) => (a.value ?? 99) - (b.value ?? 99))
  return focuses
    .map((focus) => {
      const key = part(focus, keys)
      const preferred = part(focus, preferredSet)
      const room = (x: { value: number | null }) => (x.value === null ? 0 : 20 - x.value)
      const known = focus.attributes.filter((a) => value(a) !== null).length
      const sum = [...key, ...preferred].reduce(
        (t, x) => t + (weight.get(x.attribute) ?? 0) * room(x),
        0,
      )
      return { focus, gain: known ? sum / known : 0, key, preferred }
    })
    .sort((a, b) => b.gain - a.gain || a.focus.name.localeCompare(b.focus.name))
}
