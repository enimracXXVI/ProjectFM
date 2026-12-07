import { Scale, TrendingUp, Trophy } from 'lucide-react'
import { SORT } from '../../lib/urlState'
import type { PlayerRow } from '../../data/db'
import { sortValue } from '../../lib/values'

export type View = 'profile' | 'attributes' | 'contract' | 'stats' | 'roles' | 'training' | 'traits'
export const VIEW_LABELS: Record<View, string> = {
  profile: 'Profile',
  attributes: 'Attributes',
  contract: 'Contract',
  stats: 'Stats',
  roles: 'Roles',
  training: 'Training',
  traits: 'Traits',
}
export type Role = 'outfield' | 'goalkeepers'
export type SortKey = { col: string; asc: boolean }
/** Sort columns in order, e.g. "positions-asc,ca-desc". */
export const SORTS = {
  parse: (s: string): SortKey[] => s.split(',').filter(Boolean).map(SORT.parse),
  format: (v: SortKey[]) => v.map(SORT.format).join(','),
}
/** Picked positions, e.g. "DR,DC"; none means all. */
export const LIST = {
  parse: (s: string) => s.split(',').filter(Boolean),
  format: (v: string[]) => v.join(','),
}

export const PROFILE_COLS: {
  key: string
  label: string
  get: (p: PlayerRow) => string | number | null
}[] = [
  { key: 'squad_number', label: 'No.', get: (p) => p.squad_number },
  { key: 'positions', label: 'Position', get: (p) => p.positions },
  { key: 'age', label: 'Age', get: (p) => p.age },
  { key: 'nation', label: 'Nation', get: (p) => p.nation },
  { key: 'height_cm', label: 'Height', get: (p) => p.height_cm },
  { key: 'left_foot', label: 'Left', get: (p) => p.left_foot },
  { key: 'right_foot', label: 'Right', get: (p) => p.right_foot },
  { key: 'personality', label: 'Personality', get: (p) => p.personality },
]

export const HIDDEN_COLS: typeof PROFILE_COLS = [
  { key: 'ca', label: 'CA', get: (p) => sortValue(p.extra.CA) },
  { key: 'pa', label: 'PA', get: (p) => sortValue(p.extra.PA) },
]

// Shown as stored text, sorted highest first
export const STAR_KEYS = new Set(['ca', 'pa'])
// Profile columns sorted highest first on the first click
export const HIGH_FIRST = new Set([...STAR_KEYS, 'left_foot', 'right_foot', 'height_cm'])

export const PROFILE_KEYS = new Set([...PROFILE_COLS, ...HIDDEN_COLS].map((c) => c.key))

export const SQUAD_LINKS = [
  ['/development', 'Development', TrendingUp],
  ['/compare', 'Compare', Scale],
  ['/best-xi', 'Best XI', Trophy],
] as const
