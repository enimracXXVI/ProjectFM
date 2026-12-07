import { type WorldRow } from '../../world/world'
import { type NameParts } from '../../lib/names'

export const PAGE = 100

export const input =
  'min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-base md:text-sm'

export type SortCol =
  | 'name'
  | 'age'
  | 'role'
  | 'ca'
  | 'pa'
  /** CA change since the end of an earlier season */
  | 'cad'
  | 'value'
  | 'stat'
  | 'level'
  | 'profile'
  /** Find similar: how close to the player picked */
  | 'like'
  /** Overall: visible attributes, whatever the role */
  | 'ovr'
  /** Extra columns: an attribute (a:), a hidden value (h:) or a season stat (s:). */
  | `${'a' | 'h' | 's'}:${string}`

export const EXPIRY_TEXT: Record<string, string> = {
  '6': '6 months',
  '12': '1 year',
  '24': '2 years',
}

/** "2026-08-23" plus some months, as the same kind of date. */
export function addMonths(iso: string, months: number) {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + months)
  return d.toISOString().slice(0, 10)
}

export type SortKey = { col: SortCol; asc: boolean }

/** Without a sort picked: the profile, stat or role ranked, else value. */
export function defaultSort(profile: unknown, metric: unknown, role: unknown, like = 0): SortKey {
  const col: SortCol = like
    ? 'like'
    : profile
      ? 'profile'
      : metric
        ? 'stat'
        : role
          ? 'role'
          : 'value'
  return { col, asc: false }
}

export const nameParts = (r: WorldRow): NameParts => ({
  name: r[1],
  lastName: r[18],
  commonName: r[19],
})
