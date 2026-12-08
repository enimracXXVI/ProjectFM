import type { AttributeValue } from '../import/types'
import type { RoleDef } from '../data/roles'
import { allRoleFits, type RoleWeights } from '../lib/roleFit'
import { attrNumber } from '../lib/attributes'
import { focusesForPlayer, focusesForRoles, type TrainingFocus } from './focus'
import {
  TRAINING_KEYS,
  ipTrainingRole,
  oopTrainingRole,
  type TrainingRoleCodes,
} from './individual'

export interface SuggestionRole {
  role: RoleDef
  /** Read from his training (save or app) rather than his best natural fit. */
  trained: boolean
}

/**
 * The roles a focus is suggested for: the ones he trains in and out of possession, else his best
 * natural fit in that phase. "Playing position" falls back to the best fit; None out of
 * possession means no out-of-possession role.
 */
export function suggestionRoles(
  player: {
    attributes: Record<string, AttributeValue>
    positions: string | null
    extra?: Record<string, string>
  },
  config: { roles: RoleDef[]; roleWeights: RoleWeights; trainingRoleCodes: TrainingRoleCodes },
): SuggestionRole[] {
  const x = player.extra ?? {}
  const fits = allRoleFits(player.attributes, player.positions, config.roles, config.roleWeights)
  const best = (phase: 'ip' | 'oop') =>
    fits.find((f) => f.natural && f.role.phase === phase)?.role ?? null
  const out: SuggestionRole[] = []
  const ip = ipTrainingRole(x[TRAINING_KEYS.ip], config.trainingRoleCodes, config.roles)
  const ipRole = ip?.role ?? best('ip')
  if (ipRole) out.push({ role: ipRole, trained: !!ip?.role })
  const oop = oopTrainingRole(x[TRAINING_KEYS.oop], config.trainingRoleCodes, config.roles)
  if (!oop?.none) {
    const oopRole = oop?.role ?? best('oop')
    if (oopRole) out.push({ role: oopRole, trained: !!oop?.role })
  }
  return out
}

/** The focuses FM offers him, best for his roles first. */
export function suggestFocuses(
  player: {
    attributes: Record<string, AttributeValue>
    positions: string | null
    extra?: Record<string, string>
  },
  config: {
    roles: RoleDef[]
    roleWeights: RoleWeights
    trainingRoleCodes: TrainingRoleCodes
    trainingFocuses: TrainingFocus[]
  },
) {
  const roles = suggestionRoles(player, config)
  const offered = focusesForPlayer(player.positions, config.trainingFocuses)
  const ranked = roles.length
    ? focusesForRoles(
        offered,
        roles.map((r) => r.role),
        (a) => attrNumber(player.attributes[a]),
      )
    : []
  return { roles, offered, helping: ranked.filter((r) => r.gain > 0) }
}
