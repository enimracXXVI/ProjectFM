/**
 * Squad plans: what the user means to do with a player (sell, loan out, move to a team)
 * and who he competes with for a place. Kept in players.extra, which imports leave alone.
 */
import type { PlayerRow } from '../data/db'
import { teamLabel, type Team } from '../data/teams'

export type PlanKind = 'sell' | 'loan' | 'move'
export const PLAN_KINDS: PlanKind[] = ['sell', 'loan', 'move']
/** Plans saved before "Move to" replaced promote and move down. */
const OLD_MOVES = ['promote', 'demote']

/** Keys in players.extra. */
export const PLAN_KEY = 'plan'
export const PLAN_TEAM_KEY = 'planTeam'
export const RIVALS_KEY = 'rivals'

/** Teams a player can be moved to (the two he is not in). */
export const PLAN_TEAMS: Team[] = ['first', 'u21', 'u18']

export interface PlanSettings {
  /** Names of the plans and of "competing with". */
  labels: Record<PlanKind | 'rivals', string>
  /** Chip colours. */
  colors: Record<PlanKind | 'rivals', string>
}

export const DEFAULT_PLANS: PlanSettings = {
  labels: {
    sell: 'Sell',
    loan: 'Loan out',
    move: 'Move to',
    rivals: 'Competing with',
  },
  colors: {
    sell: '#ef4444',
    loan: '#38bdf8',
    move: '#22c55e',
    rivals: '#a855f7',
  },
}

export interface Plan {
  kind: PlanKind | null
  team: Team | null
  rivals: string[]
}

export function planOf(p: Pick<PlayerRow, 'extra'>): Plan {
  const raw = p.extra[PLAN_KEY]
  const kind = OLD_MOVES.includes(raw)
    ? 'move'
    : PLAN_KINDS.includes(raw as PlanKind)
      ? (raw as PlanKind)
      : null
  const team = (p.extra[PLAN_TEAM_KEY] as Team | undefined) ?? null
  const rivals = (p.extra[RIVALS_KEY] ?? '').split(',').filter(Boolean)
  return { kind, team: kind === 'move' ? team : null, rivals }
}

/** The extra fields for a plan (null clears a field). */
export function planPatch(plan: Plan): Record<string, string | null> {
  return {
    [PLAN_KEY]: plan.kind,
    [PLAN_TEAM_KEY]: plan.kind === 'move' ? plan.team : null,
    [RIVALS_KEY]: plan.rivals.length ? plan.rivals.join(',') : null,
  }
}

/** Sort rank of a plan (Squad's Plan column): in PLAN_KINDS order, none last. */
export const planRank = (p: Pick<PlayerRow, 'extra'>): number | null => {
  const k = planOf(p).kind
  return k ? PLAN_KINDS.indexOf(k) : null
}

/** Does the player match a plan filter ("rivals": competes with someone)? */
export const hasPlan = (p: Pick<PlayerRow, 'extra'>, filter: string): boolean => {
  const plan = planOf(p)
  return filter === 'rivals' ? plan.rivals.length > 0 : plan.kind === filter
}

/** Short text of a plan: "Sell", "↑ First team", "↓ U20", "Loan out". */
export function planText(kind: PlanKind, team: Team | null, labels: Record<string, string>) {
  if (kind === 'move') return `→ ${team ? teamLabel(team) : labels.move}`
  return labels[kind]
}
