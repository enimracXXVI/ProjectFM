import { formationLabel } from '../../tactics/positions'
import type { TacticSlot } from '../../tactics/types'

export type Step = 'idea' | 'shape' | 'roles' | 'team' | 'players' | 'save'
export const STEPS: [Step, string][] = [
  ['idea', 'Game idea'],
  ['shape', 'Shape'],
  ['roles', 'Players and roles'],
  ['team', 'Team instructions'],
  ['players', 'Player instructions'],
  ['save', 'Save'],
]
export const field =
  'min-h-10 w-full min-w-0 rounded-lg border border-border bg-surface-2 px-2 text-sm'
export const next = 'min-h-11 rounded-lg bg-accent px-4 text-sm font-semibold text-black'
export const VERDICT = {
  good: 'text-emerald-400',
  fair: 'text-amber-300',
  weak: 'text-red-400',
}

export const formationOf = (slots: TacticSlot[]) => formationLabel(slots.map((s) => s.position))
export const r1 = (x: number | null) => (x === null ? '–' : Math.round(x * 10) / 10)

export const toggle = (set: Set<string>, key: string, on: boolean) => {
  const out = new Set(set)
  if (on) out.add(key)
  else out.delete(key)
  return out
}
