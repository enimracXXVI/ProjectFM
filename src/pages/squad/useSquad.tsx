import { useMemo, useState } from 'react'
import { BOOL, TEXT, useUrlState, useUrlText, oneOf } from '../../lib/urlState'
import { seasonYear, useSquadSeason, useSquadSeasons } from '../../data/seasons'
import { isGoalkeeper } from '../../data/attributeInfo'
import { isJoining, tableSections } from '../../data/config'
import type { PlayerRow } from '../../data/db'
import { TEAMS, teamOf, type Team } from '../../data/teams'

// Team filter: the teams, plus players joining the club (an agreed move; their own group)
type TeamFilter = 'all' | Team | 'joining'
const TEAM_FILTERS: (readonly [TeamFilter, string])[] = [
  ['all', 'All'],
  ...TEAMS,
  ['joining', 'Joining'],
]
const inTeam = (p: Parameters<typeof teamOf>[0], t: TeamFilter) =>
  t === 'all' || (t === 'joining' ? isJoining(p) : !isJoining(p) && teamOf(p) === t)
import { usePlayers } from '../../data/hooks'
import { attrNumber } from '../../lib/attributes'
import { useCurrentCareer } from '../../lib/career'
import { useCaHistory } from '../../world/hooks'
import { caBase, latestSeason } from '../../world/caHistory'
import { useConfig } from '../../lib/config'
import { allRoleFits, roleScore, type RoleFit, overallScore } from '../../lib/roleFit'
import { sortValue } from '../../lib/values'
import { byLastName } from '../../lib/names'
import { traitNames } from '../../data/traits'
import { positionRank } from '../../lib/positionOrder'
import { footLevel } from '../../lib/profile'
import { valueOf } from '../../lib/valueWord'
import { useAddClick } from '../../lib/addClick'
import { Chip, PositionChips } from '../../components/PositionChips'
import { MenuToggle, type FilterDef } from '../../components/filters/FilterBar'
import { hasPlan, planRank } from '../../lib/plans'
import { canPlay } from '../../tactics/analysis'
import type { PositionCode } from '../../tactics/types'
import {
  type View,
  type Role,
  type SortKey,
  SORTS,
  LIST,
  PROFILE_COLS,
  HIDDEN_COLS,
  HIGH_FIRST,
  PROFILE_KEYS,
} from './columns'
import { type TrainingCells, trainingCells } from './trainingCells'

/** The Squad page's state (kept in the address) and everything worked out from it: players, columns, filters. */
export function useSquad() {
  const career = useCurrentCareer()
  const config = useConfig()
  const { data: live, isPending, error } = usePlayers(career.id)
  // Current season from the database; past seasons from their end-of-season squad
  const [season, setSeason] = useUrlState<number | null>('season', null)
  const { data: pastSeasons } = useSquadSeasons(career.id)
  const { data: past } = useSquadSeason(career.id, season)
  const isPast = season !== null
  // Former players (sold, released, loaned out…): every player the club once had
  const [showLeft, setShowLeft] = useUrlState<boolean>('left', false, BOOL)
  const data = useMemo(() => {
    if (!isPast) {
      const all = live ?? []
      const inSquad = all.filter((p) => p.in_squad)
      return showLeft ? [...inSquad, ...all.filter((p) => !p.in_squad)] : inSquad
    }
    const squad = past?.squad ?? []
    const ids = new Set(squad.map((p) => p.id))
    // Players who left during the season come after the final squad, dimmed
    return [
      ...squad.map((p) => ({ ...p, in_squad: true })),
      ...(past?.left ?? []).filter((p) => !ids.has(p.id)).map((p) => ({ ...p, in_squad: false })),
    ]
  }, [isPast, live, past, showLeft])
  const [view, setView] = useUrlState<View>(
    'view',
    'profile',
    oneOf({
      profile: true,
      attributes: true,
      contract: true,
      stats: true,
      roles: true,
      training: true,
      traits: true,
    }),
  )
  // Phones: cards, or the full table (scrolls sideways, names stay in place)
  const [layout, setLayout] = useUrlState<'cards' | 'table'>(
    'layout',
    'cards',
    oneOf({ cards: true, table: true }),
  )
  const [role, setRole] = useUrlState<Role>(
    'role',
    'outfield',
    oneOf({ outfield: true, goalkeepers: true }),
  )
  const [filter, filterField] = useUrlText('q')
  const [team, setTeam] = useUrlState<TeamFilter>(
    'team',
    'all',
    oneOf({ all: true, first: true, u21: true, u18: true, yc: true, loan: true, joining: true }),
  )
  // Click a header: sort by it; Shift+click or double tap: sort by it next (1, 2, 3…)
  const [sorts, setSorts] = useUrlState<SortKey[]>(
    'sort',
    [{ col: 'squad_number', asc: true }],
    SORTS as never,
  )
  // Players who can play any picked position (FM rating at least Settings > Tactics' minimum)
  const [pos, setPos] = useUrlState<string[]>('pos', [], LIST as never)
  const pick = useAddClick()
  // Squad plans: only players with these plans (none: everyone)
  const [planFilter, setPlanFilter] = useUrlState<string[]>('plans', [], LIST as never)
  const [editing, setEditing] = useState<PlayerRow | null>(null)
  const profileCols = useMemo(
    () => (config.showHidden ? [...PROFILE_COLS, ...HIDDEN_COLS] : PROFILE_COLS),
    [config.showHidden],
  )
  const [roleId, setRoleId] = useUrlState('roleId', config.roles[0]?.id ?? '', TEXT)
  const selectedRole = config.roles.find((r) => r.id === roleId) ?? config.roles[0]

  // Role fit per player: selected role, best natural role in and out of possession
  const fits = useMemo(() => {
    const map = new Map<
      string,
      { sel: number | null; ovr: number | null; ip?: RoleFit; oop?: RoleFit }
    >()
    for (const p of data ?? []) {
      const all = allRoleFits(p.attributes, p.positions, config.roles, config.roleWeights)
      map.set(p.id, {
        sel: selectedRole ? roleScore(p.attributes, selectedRole, config.roleWeights) : null,
        ovr: overallScore(p.attributes, p.positions, config.roleWeights),
        ip: all.find((f) => f.natural && f.role.phase === 'ip'),
        oop: all.find((f) => f.natural && f.role.phase === 'oop'),
      })
    }
    return map
  }, [data, config.roles, config.roleWeights, selectedRole])

  // Individual training read from the save (Squad > Training)
  const training = useMemo(() => {
    const map = new Map<string, TrainingCells>()
    for (const p of data ?? []) map.set(p.id, trainingCells(p, config))
    return map
  }, [data, config])

  // Player traits (from the save), and which of them the squad has, most common first
  const [trait, setTrait] = useUrlState('trait', '', TEXT)
  const traitsOf = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const p of data ?? []) map.set(p.id, traitNames(p.extra.Traits, config.traitNames))
    return map
  }, [data, config.traitNames])
  const squadTraits = useMemo(() => {
    const count = new Map<string, number>()
    for (const list of traitsOf.values())
      for (const t of list) count.set(t, (count.get(t) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [traitsOf])

  const players = useMemo(() => {
    const q = filter.toLowerCase()
    const list = (data ?? []).filter(
      (p) =>
        inTeam(p, team) &&
        (view !== 'traits' || !trait || (traitsOf.get(p.id) ?? []).includes(trait)) &&
        (view !== 'attributes' || isGoalkeeper(p.positions) === (role === 'goalkeepers')) &&
        (!pos.length || pos.some((x) => canPlay(p, x as PositionCode, config.positionMin))) &&
        (!planFilter.length || planFilter.some((f) => hasPlan(p, f))) &&
        (!q || p.name.toLowerCase().includes(q) || (p.positions ?? '').toLowerCase().includes(q)),
    )
    const value = (p: PlayerRow, col: string): string | number | null => {
      if (col === 'name') return p.name
      if (col.startsWith('x:')) {
        const text = p.extra[col.slice(2)]
        // Playing Time in FM's order (Settings > Position order), highest first
        if (col === 'x:Playing Time' && text) {
          const i = config.playingTimeOrder.findIndex((w) => w.toLowerCase() === text.toLowerCase())
          return i < 0 ? 0 : config.playingTimeOrder.length - i
        }
        return sortValue(text) ?? (text?.trim() || null)
      }
      if (col === 'left_foot' || col === 'right_foot') {
        const f = footLevel(p[col], config.footWords, config.footMins)
        const n = valueOf(p[col] ?? '')
        return n !== null && n > 0 ? n : f ? (config.footMins[f.level - 1] ?? f.level) : null
      }
      if (col === 'r:sel') return fits.get(p.id)?.sel ?? null
      if (col === 'r:ovr') return fits.get(p.id)?.ovr ?? null
      if (col === 'r:ip') return fits.get(p.id)?.ip?.score ?? null
      if (col === 'r:oop') return fits.get(p.id)?.oop?.score ?? null
      if (col === 'tr:count') return traitsOf.get(p.id)?.length ?? 0
      if (col.startsWith('t:'))
        return training.get(p.id)?.[col.slice(2) as keyof TrainingCells]?.sort ?? null
      if (col === 'positions') return positionRank(p, config.positionOrder)
      if (col === 'team') return TEAMS.findIndex(([t]) => t === teamOf(p))
      if (col === 'plan') return planRank(p)
      const profile = profileCols.find((c) => c.key === col)
      return profile ? profile.get(p) : attrNumber(p.attributes[col])
    }
    const compare = (a: PlayerRow, b: PlayerRow, key: SortKey): number => {
      // Names sort by last name (or nickname)
      if (key.col === 'name') return key.asc ? byLastName(a, b) : byLastName(b, a)
      const [x, y] = [value(a, key.col), value(b, key.col)]
      if (x === y) return 0
      if (x === null) return 1
      if (y === null) return -1
      const r =
        typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return key.asc ? r : -r
    }
    return list.sort((a, b) => {
      for (const key of sorts) {
        const r = compare(a, b, key)
        if (r) return r
      }
      return byLastName(a, b)
    })
  }, [
    data,
    filter,
    sorts,
    pos,
    planFilter,
    config.positionMin,
    config.playingTimeOrder,
    config.footWords,
    config.footMins,
    view,
    role,
    fits,
    training,
    traitsOf,
    trait,
    profileCols,
    team,
    config.positionOrder,
  ])

  // Only sections/columns that have data for the players shown
  const sections = useMemo(
    () =>
      tableSections(config.layout, role)
        .map((s) => ({
          ...s,
          attributes: s.attributes.filter((a) =>
            players.some((p) => p.attributes[a] !== undefined),
          ),
        }))
        .filter((s) => s.attributes.length > 0),
    [role, players, config.layout],
  )

  // Contract / stats columns that have data
  const extraView = view === 'contract' || view === 'stats' ? config.views[view] : undefined
  const extraCols = useMemo(
    () =>
      (extraView?.columns ?? []).filter((c) => players.some((p) => p.extra[c.key] !== undefined)),
    [extraView, players],
  )

  // Attributes read best highest-first; text/profile columns lowest-first
  const firstAsc = (col: string) =>
    col === 'team' ||
    col === 'plan' ||
    col === 'name' ||
    (PROFILE_KEYS.has(col) && !HIGH_FIRST.has(col))
  const toggleSort = (col: string, shift = false) =>
    setSorts(
      pick(
        `sort:${col}`,
        shift,
        sorts,
        // Only this column (clicking the only sort column flips it)
        (base) =>
          base.length === 1 && base[0].col === col
            ? [{ col, asc: !base[0].asc }]
            : [{ col, asc: firstAsc(col) }],
        // Next sort column (one already sorted by flips)
        (base) =>
          base.some((k) => k.col === col)
            ? base.map((k) => (k.col === col ? { col, asc: !k.asc } : k))
            : [...base, { col, asc: firstAsc(col) }],
      ),
    )

  // Squad filters, as chips under the bar
  const leftCount = (live ?? []).filter((p) => !p.in_squad).length
  const planLabels: Record<string, string> = {
    sell: config.plans.labels.sell,
    loan: config.plans.labels.loan,
    move: config.plans.labels.move.replace(/ to$/, ''),
    rivals: config.plans.labels.rivals,
  }
  const filterDefs: FilterDef[] = [
    {
      id: 'pos',
      label: 'Position',
      active: pos.length > 0,
      summary: pos.join(', '),
      clear: () => setPos([]),
      editor: <PositionChips codes={config.positionOrder} value={pos} onChange={setPos} />,
      wide: true,
    },
    {
      id: 'plan',
      label: 'Plan',
      active: planFilter.length > 0,
      summary: planFilter.map((p) => planLabels[p] ?? p).join(', '),
      clear: () => setPlanFilter([]),
      editor: (
        <PositionChips
          codes={['sell', 'loan', 'move', 'rivals']}
          labels={planLabels}
          label="Plans"
          allLabel="All plans"
          value={planFilter}
          onChange={setPlanFilter}
        />
      ),
    },
    {
      id: 'team',
      label: 'Team',
      active: team !== 'all',
      summary: TEAM_FILTERS.find(([t]) => t === team)?.[1] ?? team,
      clear: () => setTeam('all'),
      editor: (
        <div className="flex flex-wrap gap-1">
          {TEAM_FILTERS.map(([t, l]) => (
            <Chip key={t} on={team === t} onClick={() => setTeam(t)}>
              {l}
            </Chip>
          ))}
        </div>
      ),
    },
    ...(!isPast
      ? [
          {
            id: 'left',
            label: 'Players who left',
            active: showLeft,
            summary: `shown (${leftCount})`,
            clear: () => setShowLeft(false),
            editor: (
              <MenuToggle checked={showLeft} onChange={setShowLeft} hint="Dimmed after the squad">
                Show the {leftCount} players who left
              </MenuToggle>
            ),
          },
        ]
      : []),
    ...(view === 'traits'
      ? [
          {
            id: 'trait',
            label: 'Trait',
            active: !!trait,
            summary: trait,
            clear: () => setTrait(''),
            editor: (
              <select
                aria-label="Trait"
                value={trait}
                onChange={(e) => setTrait(e.target.value)}
                className="min-h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm"
              >
                <option value="">All traits</option>
                {squadTraits.map(([t, n]) => (
                  <option key={t} value={t}>
                    {t} ({n})
                  </option>
                ))}
              </select>
            ),
          },
        ]
      : []),
  ]
  const total = data.filter((p) => p.in_squad).length
  const currentYear = seasonYear(career.current_season)
  // CA swing as in World (this season only): against the end of last season, else the start of this one
  const { data: caHistory } = useCaHistory(career.id)
  const caThen = useMemo(() => caBase(caHistory, latestSeason(caHistory), ''), [caHistory])
  const caDiff = (p: PlayerRow): number | null => {
    const then = p.fm_uid != null ? caThen?.ca.get(p.fm_uid) : undefined
    const now = Number(p.extra.CA)
    return !isPast && then != null && now > 0 ? now - then : null
  }
  const seasonOptions = (pastSeasons ?? []).filter((y) => y !== currentYear)
  return {
    career,
    caDiff,
    config,
    live,
    isPending,
    error,
    season,
    setSeason,
    pastSeasons,
    past,
    isPast,
    showLeft,
    setShowLeft,
    data,
    view,
    setView,
    layout,
    setLayout,
    role,
    setRole,
    filter,
    filterField,
    team,
    setTeam,
    sorts,
    setSorts,
    pos,
    setPos,
    pick,
    planFilter,
    setPlanFilter,
    editing,
    setEditing,
    profileCols,
    roleId,
    setRoleId,
    selectedRole,
    fits,
    training,
    trait,
    setTrait,
    traitsOf,
    squadTraits,
    players,
    sections,
    extraView,
    extraCols,
    firstAsc,
    toggleSort,
    leftCount,
    planLabels,
    filterDefs,
    total,
    currentYear,
    seasonOptions,
  }
}

export type SquadState = ReturnType<typeof useSquad>
