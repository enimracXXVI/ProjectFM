import { type ReactNode } from 'react'
import { nationId } from '../../lib/pictures'
import { ATTRIBUTE_INFO } from '../../data/attributeInfo'
import { attributeLabel, type AppConfig } from '../../data/config'
import { roleShort, type RoleDef } from '../../data/roles'
import { HIDDEN_PLAYER_ATTRS, PERSONALITY_KEYS } from '../../import/dump'
import type { PlayerRow } from '../../data/db'
import {
  HIGH_IS_BAD,
  attrColor,
  parsePositionRatings,
  scoreTextColor,
  valueColor,
} from '../../lib/attributes'
import { allRoleFits, roleScore } from '../../lib/roleFit'
import { footLevel, footText } from '../../lib/profile'
import { Pic } from './Pic'

type Cell = {
  text: string
  /** Shown instead of the text (a flag or crest); the text is then its name on hover / tap. */
  node?: ReactNode
  /** Hover text, e.g. a role's full name. */
  title?: string
  className?: string
  best?: boolean
  equal?: boolean
  /** Words: the font shrinks so a long word fits instead of breaking. */
  fit?: boolean
}
export type Row =
  | { type: 'group'; label: string }
  | { type: 'row'; label: string; title?: string; cells: Cell[]; mark?: 'key' | 'preferred' }

const textCells = (values: (string | null | undefined)[]): Cell[] =>
  values.map((v) => ({ text: v ?? '–', fit: true }))

/** Number cells; the best value is marked. `color` colours each value. */
function numCells(
  values: (number | null)[],
  opts: {
    best?: 'high' | 'low' | 'none'
    color?: (v: number) => string
    format?: (v: number) => string
  } = {},
): Cell[] {
  const best = opts.best ?? 'high'
  const known = values.filter((v): v is number => v !== null)
  const top =
    known.length > 1 && best !== 'none'
      ? best === 'high'
        ? Math.max(...known)
        : Math.min(...known)
      : null
  // Everyone the same: an equal sign, not a "best" on each
  const equal =
    known.length > 1 && known.length === values.length && known.every((v) => v === known[0])
  return values.map((v) =>
    v === null
      ? { text: '–', className: 'text-muted' }
      : {
          text: opts.format ? opts.format(v) : String(v),
          className: opts.color?.(v),
          best: !equal && v === top,
          equal: equal && best !== 'none',
        },
  )
}

export function buildRows(
  players: PlayerRow[],
  role: RoleDef | undefined,
  config: AppConfig,
): Row[] {
  const rows: Row[] = []
  const group = (label: string) => rows.push({ type: 'group', label })
  const row = (label: string, cells: Cell[], mark?: 'key' | 'preferred', title?: string) =>
    rows.push({ type: 'row', label, cells, mark, title })

  group('Profile')
  row(
    'Age',
    numCells(
      players.map((p) => p.age),
      { best: 'none' },
    ),
  )
  // Flag and crest; the name shows on hover / tap
  row(
    'Nation',
    players.map((p) =>
      p.nation
        ? { text: p.nation, node: <Pic kind="flag" id={nationId(p.nation)} name={p.nation} /> }
        : { text: '–' },
    ),
  )
  row(
    'Club',
    players.map((p) => {
      const name = p.extra.Club ?? 'Your squad'
      return { text: name, node: <Pic kind="club" id={p.extra['Club ID']} name={name} /> }
    }),
  )
  row(
    'Height (cm)',
    numCells(
      players.map((p) => p.height_cm),
      { best: 'none' },
    ),
  )
  // Both feet on one row as numbers (left/right); the words on hover
  row(
    'L/R foot',
    players.map((p) => {
      const feet = [p.left_foot, p.right_foot].map((f) =>
        footLevel(f, config.footWords, config.footMins),
      )
      const short = feet.map((f) => (f ? (f.value ?? f.word) : '–'))
      const long = [p.left_foot, p.right_foot].map(
        (f) => footText(f, config.footWords, config.footMins) ?? '–',
      )
      return { text: short.join('/'), title: `Left: ${long[0]} · Right: ${long[1]}` }
    }),
    undefined,
    'Left foot / right foot',
  )
  row('Personality', textCells(players.map((p) => p.personality)))
  for (const [label, key] of [
    ['Wage', 'Wage'],
    ['Transfer value', 'Transfer Value'],
    ['Contract expires', 'Expires'],
  ])
    if (players.some((p) => p.extra[key]))
      row(label, textCells(players.map((p) => shortMoneyOrDate(p.extra[key]))))

  const ratings = players.map((p) => parsePositionRatings(p.extra['Reader positions']))
  const positions = POSITION_ORDER.filter((pos) => ratings.some((r) => (r[pos] ?? 0) >= 10))
  if (positions.length) {
    group('Positions')
    for (const pos of positions)
      row(
        pos,
        numCells(
          ratings.map((r) => r[pos] ?? null),
          { color: (v) => attrColor(v) },
        ),
      )
  }

  group('Roles')
  if (role)
    row(
      roleShort(role),
      numCells(
        players.map((p) => roleScore(p.attributes, role, config.roleWeights)),
        { color: scoreTextColor },
      ),
      undefined,
      role.name,
    )
  for (const phase of ['ip', 'oop'] as const) {
    const fits = players.map(
      (p) =>
        allRoleFits(p.attributes, p.positions, config.roles, config.roleWeights).find(
          (x) => x.natural && x.role.phase === phase,
        ) ?? null,
    )
    row(
      phase === 'ip' ? 'Best IP role' : 'Best OOP role',
      fits.map((f) =>
        f
          ? {
              text: `${roleShort(f.role)} (${f.score})`,
              title: f.role.name,
              className: scoreTextColor(f.score),
            }
          : { text: '–' },
      ),
      undefined,
      phase === 'ip' ? 'Best role in possession' : 'Best role out of possession',
    )
  }

  if (config.showHidden) {
    const hidden = ['CA', 'PA', ...HIDDEN_PLAYER_ATTRS, ...PERSONALITY_KEYS.map(([, l]) => l)]
    const shown = hidden.filter((k) => players.some((p) => p.extra[k]))
    if (shown.length) {
      group('Hidden')
      for (const k of shown) {
        const nums = players.map((p) => (p.extra[k] ? Number(p.extra[k]) : null))
        const scale20 = k !== 'CA' && k !== 'PA'
        // Short name from Settings > Attributes, the full one on hover
        const short = config.attributes[k]?.abbr || ATTRIBUTE_INFO[k]?.abbr || k
        row(
          short,
          numCells(nums, {
            best: HIGH_IS_BAD.has(k) ? 'low' : 'high',
            color: scale20 ? (v) => valueColor(k, v) : (v) => attrColor(v / 10),
          }),
          undefined,
          short !== k ? attributeLabel(config, k) : undefined,
        )
      }
    }
  }
  return rows
}

const POSITION_ORDER = [
  'GK',
  'SW',
  'DL',
  'DC',
  'DR',
  'WBL',
  'DM',
  'WBR',
  'ML',
  'MC',
  'MR',
  'AML',
  'AMC',
  'AMR',
  'ST',
]

/** Wage without "p/a" (the (i) says wages are per year) and dates as dd/mm/yy. */
function shortMoneyOrDate(v: string | undefined): string | undefined {
  if (!v) return v
  const date = v.match(/^(\d{1,2})\/(\d{1,2})\/\d{2}(\d{2})$/)
  if (date) return `${date[1].padStart(2, '0')}/${date[2].padStart(2, '0')}/${date[3]}`
  return v.replace(/\s*p\/a$/, '')
}
