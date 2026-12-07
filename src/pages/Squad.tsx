import { clsx } from 'clsx'
import { MobileOptions } from '../components/MobileOptions'
import { PlayerCard } from '../components/PlayerCard'
import { CopyName } from '../components/CopyName'
import { Face, Flag } from '../components/Pictures'
import { PositionPills } from '../components/PositionPills'
import { useMemo, useState } from 'react'
import { BOOL, TEXT, useUrlState, useUrlText } from '../lib/urlState'
import { seasonText, seasonYear, useSquadSeason, useSquadSeasons } from '../data/seasons'
import { Link } from 'react-router-dom'
import { StatusChip } from '../components/StatusChip'
import { TeamBadge, TeamName } from '../components/TeamBadge'
import { PageHeader, ImportButton, Placeholder } from '../components/ui'
import { FIELD_INFO, isGoalkeeper } from '../data/attributeInfo'
import { attributeLabel, isLoanedIn, tableSections } from '../data/config'
import type { PlayerRow } from '../data/db'
import { TEAMS, teamOf, type Team } from '../data/teams'
import { loanNameStyle, loanRowStyle } from '../lib/loanStyle'
import { usePlayers } from '../data/hooks'
import { attrColor, attrNumber, formatAttr } from '../lib/attributes'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { allRoleFits, roleScore, type RoleFit } from '../lib/roleFit'
import { sortValue } from '../lib/values'
import { byLastName } from '../lib/names'
import { traitNames } from '../data/traits'
import { positionRank } from '../lib/positionOrder'
import { footLevel } from '../lib/profile'
import { valueOf } from '../lib/valueWord'
import { useAddClick } from '../lib/addClick'
import { Chip, PositionChips } from '../components/PositionChips'
import {
  BarButton,
  FilterChips,
  MenuToggle,
  Popover,
  type FilterDef,
} from '../components/filters/FilterBar'
import { SearchInput } from '../components/TextInput'
import { PlanChips, PlanDialog } from '../components/Plans'
import { hasPlan, planOf, planRank } from '../lib/plans'
import { canPlay } from '../tactics/analysis'
import type { PositionCode } from '../tactics/types'
import {
  type View,
  VIEW_LABELS,
  type Role,
  type SortKey,
  SORTS,
  LIST,
  PROFILE_COLS,
  HIDDEN_COLS,
  STAR_KEYS,
  HIGH_FIRST,
  PROFILE_KEYS,
  SQUAD_LINKS,
} from './squad/columns'
import { ScoreCell, Segmented, SortHeader } from './squad/parts'
import { type TrainingCells, TRAINING_COLS, trainingCells } from './squad/trainingCells'
import { TrainingSelect, FocusCell } from './squad/Training'

export function Squad() {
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
  const [view, setView] = useUrlState<View>('view', 'profile', TEXT as never)
  // Phones: cards, or the full table (scrolls sideways, names stay in place)
  const [layout, setLayout] = useUrlState<'cards' | 'table'>('layout', 'cards', TEXT as never)
  const [role, setRole] = useUrlState<Role>('role', 'outfield', TEXT as never)
  const [filter, filterField] = useUrlText('q')
  const [team, setTeam] = useUrlState<'all' | Team>('team', 'all', TEXT as never)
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
    const map = new Map<string, { sel: number | null; ip?: RoleFit; oop?: RoleFit }>()
    for (const p of data ?? []) {
      const all = allRoleFits(p.attributes, p.positions, config.roles, config.roleWeights)
      map.set(p.id, {
        sel: selectedRole ? roleScore(p.attributes, selectedRole, config.roleWeights) : null,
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
        (team === 'all' || teamOf(p) === team) &&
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
      summary: TEAMS.find(([t]) => t === team)?.[1] ?? team,
      clear: () => setTeam('all'),
      editor: (
        <div className="flex flex-wrap gap-1">
          {[['all', 'All'] as const, ...TEAMS].map(([t, l]) => (
            <Chip key={t} on={team === t} onClick={() => setTeam(t as 'all' | Team)}>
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

  if (isPending) return <PageHeader title="Squad" />
  if (error) return <Placeholder>{error.message}</Placeholder>

  const total = data.filter((p) => p.in_squad).length
  const currentYear = seasonYear(career.current_season)
  const seasonOptions = (pastSeasons ?? []).filter((y) => y !== currentYear)

  return (
    <>
      {editing && <PlanDialog player={editing} squad={data} onClose={() => setEditing(null)} />}
      <PageHeader
        title="Squad"
        count={total}
        actions={
          <div className="hidden flex-wrap gap-2 md:flex">
            {SQUAD_LINKS.map(([to, label, Icon]) => (
              <Link
                key={to}
                to={to}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface-2"
              >
                <Icon className="size-4 text-accent" aria-hidden />
                {label}
              </Link>
            ))}
          </div>
        }
      />

      {total === 0 && !isPast ? (
        <Placeholder action={<ImportButton />}>
          No players yet. Import your FM save to bring in your squad, with attributes, positions,
          contracts and season stats.
        </Placeholder>
      ) : (
        <>
          <section className="mb-3 grid gap-2">
            {/* One slim bar: search, columns, season; filters as chips under it */}
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                placeholder="Name or position, then Enter"
                aria-label="Filter players"
                {...filterField}
                className="min-h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-base sm:w-64 sm:flex-none md:text-sm"
              />
              <MobileOptions id="squad" count={season ? 1 : 0}>
                {SQUAD_LINKS.map(([to, label, Icon]) => (
                  <Link
                    key={to}
                    to={to}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold md:hidden"
                  >
                    <Icon className="size-4 text-accent" aria-hidden />
                    {label}
                  </Link>
                ))}
                <div className="basis-full md:hidden" />
                <div className="md:hidden">
                  <Segmented
                    label="Layout"
                    value={layout}
                    onChange={setLayout}
                    options={[
                      ['cards', 'Cards'],
                      ['table', 'Table'],
                    ]}
                  />
                </div>
                <div className={clsx(layout === 'table' ? 'block' : 'hidden md:block')}>
                  <Popover
                    title="Columns"
                    button={(open, toggle) => (
                      <BarButton active={open} onClick={toggle}>
                        Columns: {VIEW_LABELS[view]}
                        {view === 'roles' && selectedRole ? ` · ${selectedRole.name}` : ''}
                        {view === 'attributes'
                          ? ` · ${role === 'goalkeepers' ? 'GK' : 'Outfield'}`
                          : ''}
                      </BarButton>
                    )}
                  >
                    <div className="grid gap-3">
                      <ul className="grid gap-0.5 text-sm">
                        {(Object.keys(VIEW_LABELS) as View[]).map((v) => (
                          <li key={v}>
                            <button
                              type="button"
                              aria-pressed={view === v}
                              onClick={() => setView(v)}
                              className={clsx(
                                'flex min-h-10 w-full items-center rounded-md px-2 text-left hover:bg-surface-2',
                                view === v && 'bg-surface-2 font-semibold text-text',
                              )}
                            >
                              {VIEW_LABELS[v]}
                            </button>
                          </li>
                        ))}
                      </ul>
                      {view === 'roles' && (
                        <select
                          aria-label="Role"
                          value={selectedRole?.id ?? ''}
                          onChange={(e) => {
                            setRoleId(e.target.value)
                            setSorts([{ col: 'r:sel', asc: false }])
                          }}
                          className="min-h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm"
                        >
                          {(['ip', 'oop'] as const).map((phase) => (
                            <optgroup
                              key={phase}
                              label={phase === 'ip' ? 'In possession' : 'Out of possession'}
                            >
                              {config.roles
                                .filter((r) => r.phase === phase)
                                .map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.name}
                                  </option>
                                ))}
                            </optgroup>
                          ))}
                        </select>
                      )}
                      {view === 'attributes' && (
                        <Segmented
                          label="Players"
                          value={role}
                          onChange={setRole}
                          options={[
                            ['outfield', 'Outfield'],
                            ['goalkeepers', 'Goalkeepers'],
                          ]}
                        />
                      )}
                    </div>
                  </Popover>
                </div>
                {seasonOptions.length > 0 && (
                  <select
                    aria-label="Season"
                    value={season ?? ''}
                    onChange={(e) => setSeason(e.target.value ? Number(e.target.value) : null)}
                    className="min-h-10 rounded-lg border border-border bg-surface px-3 text-sm"
                  >
                    <option value="">{career.current_season ?? 'Current season'} (current)</option>
                    {seasonOptions.map((y) => (
                      <option key={y} value={y}>
                        {seasonText(y)}
                      </option>
                    ))}
                  </select>
                )}
              </MobileOptions>
            </div>
            <FilterChips filters={filterDefs} count={`${players.length} players`} />
          </section>

          {/* Phones: cards */}
          <ul
            className={clsx(
              'grid grid-cols-[minmax(0,1fr)] gap-2 md:hidden',
              layout === 'table' && 'hidden',
            )}
          >
            {players.map((p) => (
              <li key={p.id}>
                <PlayerCard
                  to={`/squad/${p.id}`}
                  faceId={p.fm_uid}
                  number={p.squad_number}
                  name={p.name}
                  dim={!p.in_squad}
                  style={isLoanedIn(p) ? loanRowStyle(config.loanColors) : undefined}
                  nameStyle={isLoanedIn(p) ? loanNameStyle(config.loanColors) : undefined}
                  nameTitle={isLoanedIn(p) ? `On loan from ${p.extra['Loan from']}` : undefined}
                  badges={
                    <>
                      <TeamBadge player={p} />
                      <StatusChip code={p.extra.status} />
                      <PlanChips player={p} squad={data} onEdit={() => setEditing(p)} />
                    </>
                  }
                  right={
                    <>
                      {/* CA/PA (when hidden values are shown) wins over age when space is short */}
                      {config.showHidden && p.extra.CA != null && (
                        <span className="text-muted tabular-nums">
                          {String(p.extra.CA)}/{String(p.extra.PA ?? '–')}
                        </span>
                      )}
                      <span
                        className={clsx(
                          'text-muted',
                          config.showHidden && p.extra.CA != null && 'hidden @[20rem]:inline',
                        )}
                      >
                        {p.age}
                      </span>
                    </>
                  }
                  meta={
                    <>
                      <PositionPills text={p.positions} />
                      <span className="inline-flex items-center gap-1">
                        <Flag nation={p.nation} />
                        {p.nation}
                      </span>
                    </>
                  }
                />
              </li>
            ))}
          </ul>

          {/* Tablet / desktop: table */}
          <div
            className={clsx(
              'overflow-x-auto rounded-xl border border-border md:block',
              layout === 'table' ? 'block' : 'hidden',
            )}
          >
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-[2] bg-surface-2 text-left text-xs tracking-wide text-muted uppercase">
                {view === 'attributes' && (
                  <tr className="border-b border-border">
                    <th className="sticky left-0 z-[1] bg-surface-2 shadow-[inset_-1px_0_0_var(--color-border)]" />
                    {sections.map((s, i) => (
                      <th
                        key={i}
                        colSpan={s.attributes.length}
                        className="border-l-2 border-border px-2 pt-2 pb-1 text-center font-semibold text-text/80"
                      >
                        {s.label}
                      </th>
                    ))}
                  </tr>
                )}
                <tr>
                  <SortHeader
                    col="name"
                    label="Player"
                    info={FIELD_INFO.Player}
                    sorts={sorts}
                    onSort={toggleSort}
                    sticky
                  />
                  {view === 'traits' ? (
                    <>
                      <SortHeader
                        col="positions"
                        label="Position"
                        sorts={sorts}
                        onSort={toggleSort}
                      />
                      <SortHeader
                        col="tr:count"
                        label="No."
                        title="Number of traits"
                        sorts={sorts}
                        onSort={toggleSort}
                      />
                      <th className="px-4 py-2 font-normal">Traits</th>
                    </>
                  ) : view === 'training' ? (
                    <>
                      <SortHeader
                        col="positions"
                        label="Position"
                        sorts={sorts}
                        onSort={toggleSort}
                      />
                      {TRAINING_COLS.map(([key, label]) => (
                        <SortHeader
                          key={key}
                          col={`t:${key}`}
                          label={label}
                          sorts={sorts}
                          onSort={toggleSort}
                        />
                      ))}
                    </>
                  ) : view === 'roles' ? (
                    <>
                      <SortHeader
                        col="r:sel"
                        label={selectedRole?.name ?? 'Role'}
                        title={selectedRole?.name}
                        info={
                          selectedRole &&
                          `Key: ${selectedRole.key.join(', ')}. Preferred: ${selectedRole.preferred.join(', ')}.`
                        }
                        sorts={sorts}
                        onSort={toggleSort}
                      />
                      <SortHeader
                        col="r:ip"
                        label="Best role in possession"
                        sorts={sorts}
                        onSort={toggleSort}
                      />
                      <SortHeader
                        col="r:oop"
                        label="Best role out of possession"
                        sorts={sorts}
                        onSort={toggleSort}
                      />
                    </>
                  ) : extraView ? (
                    extraCols.map((c) => (
                      <SortHeader
                        key={c.key}
                        col={`x:${c.key}`}
                        label={c.short}
                        title={c.label || c.key}
                        info={c.description || undefined}
                        showTitleOnly
                        sorts={sorts}
                        onSort={toggleSort}
                        compact
                      />
                    ))
                  ) : view === 'profile' ? (
                    <>
                      <SortHeader col="team" label="Team" sorts={sorts} onSort={toggleSort} />
                      <SortHeader col="plan" label="Plan" sorts={sorts} onSort={toggleSort} />
                      {profileCols.map((c) => (
                        <SortHeader
                          key={c.key}
                          col={c.key}
                          label={c.label}
                          info={FIELD_INFO[c.label]}
                          sorts={sorts}
                          onSort={toggleSort}
                        />
                      ))}
                    </>
                  ) : (
                    sections.flatMap((s) =>
                      s.attributes.map((a, i) => (
                        <SortHeader
                          key={a}
                          col={a}
                          label={config.attributes[a]?.abbr || a.slice(0, 3)}
                          title={attributeLabel(config, a)}
                          info={config.attributes[a]?.description || undefined}
                          sorts={sorts}
                          onSort={toggleSort}
                          compact
                          separator={i === 0}
                        />
                      )),
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface tabular-nums">
                {players.map((p) => (
                  <tr
                    key={p.id}
                    className={clsx(
                      'group bg-surface hover:bg-surface-2',
                      // Fade former players' cells (not the row: the frozen cell must stay opaque)
                      !p.in_squad && '[&>td]:text-muted [&>td>*]:opacity-50',
                    )}
                    style={isLoanedIn(p) ? loanRowStyle(config.loanColors) : undefined}
                  >
                    <td
                      className="sticky left-0 z-[1] bg-surface px-2 py-2.5 whitespace-nowrap shadow-[inset_-1px_0_0_var(--color-border)] group-hover:bg-surface-2 md:px-4"
                      style={isLoanedIn(p) ? loanRowStyle(config.loanColors) : undefined}
                    >
                      <span className="inline-flex items-center gap-1 align-middle">
                        <Link
                          to={`/squad/${p.id}`}
                          className="inline-flex items-center gap-2 font-medium hover:text-accent"
                        >
                          <Face
                            id={p.fm_uid}
                            className="size-7 shrink-0 rounded-full bg-surface-2 ring-1 ring-white/10"
                          />
                          {/* Phones: a short name column, so the figures beside it can be seen */}
                          <span
                            className="max-w-[7.5rem] truncate md:max-w-none"
                            style={isLoanedIn(p) ? loanNameStyle(config.loanColors) : undefined}
                            title={
                              isLoanedIn(p) ? `On loan from ${p.extra['Loan from']}` : undefined
                            }
                          >
                            {p.name}
                          </span>
                        </Link>
                        <span className="hidden md:contents">
                          <CopyName name={p.name} />
                        </span>
                      </span>{' '}
                      <span className="hidden md:inline">
                        <TeamBadge player={p} /> <StatusChip code={p.extra.status} />{' '}
                        <PlanChips player={p} squad={data} onEdit={() => setEditing(p)} />
                      </span>
                    </td>
                    {view === 'traits' ? (
                      <>
                        <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                          {p.positions ?? '–'}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {traitsOf.get(p.id)?.length ?? 0}
                        </td>
                        <td className="min-w-72 px-4 py-2">
                          {(traitsOf.get(p.id) ?? []).length ? (
                            <span className="flex flex-wrap gap-1">
                              {(traitsOf.get(p.id) ?? []).map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setTrait(trait === t ? '' : t)}
                                  title={
                                    trait === t
                                      ? 'Show all traits'
                                      : `Only players who ${t.toLowerCase()}`
                                  }
                                  className={clsx(
                                    'rounded-md border px-2 py-0.5 text-xs',
                                    trait === t
                                      ? 'border-accent bg-accent/15 text-text'
                                      : 'border-border text-muted hover:text-text',
                                  )}
                                >
                                  {t}
                                </button>
                              ))}
                            </span>
                          ) : (
                            <span className="text-muted">No traits</span>
                          )}
                        </td>
                      </>
                    ) : view === 'training' ? (
                      <>
                        <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                          {p.positions ?? '–'}
                        </td>
                        {TRAINING_COLS.map(([key]) => (
                          <td key={key} className="px-2 py-1.5 whitespace-nowrap">
                            {isPast ? (
                              <span className="px-2 text-muted">
                                {training.get(p.id)?.[key]?.text ?? '–'}
                              </span>
                            ) : key === 'focus' ? (
                              <FocusCell player={p} />
                            ) : (
                              <TrainingSelect player={p} field={key} />
                            )}
                          </td>
                        ))}
                      </>
                    ) : view === 'roles' ? (
                      <>
                        <td className="px-4 py-2.5">
                          <ScoreCell score={fits.get(p.id)?.sel ?? null} />
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <ScoreCell
                            score={fits.get(p.id)?.ip?.score ?? null}
                            label={fits.get(p.id)?.ip?.role.name}
                          />
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <ScoreCell
                            score={fits.get(p.id)?.oop?.score ?? null}
                            label={fits.get(p.id)?.oop?.role.name}
                          />
                        </td>
                      </>
                    ) : extraView ? (
                      extraCols.map((c) => (
                        <td key={c.key} className="px-2 py-2.5 text-center whitespace-nowrap">
                          <span>{p.extra[c.key] ?? '–'}</span>
                        </td>
                      ))
                    ) : view === 'profile' ? (
                      [
                        <td key="team" className="px-4 py-1.5">
                          {isPast ? <TeamBadge player={p} /> : <TeamName player={p} />}
                        </td>,
                        <td key="plan" className="px-4 py-1.5 whitespace-nowrap">
                          {planOf(p).kind || planOf(p).rivals.length ? (
                            <PlanChips player={p} squad={data} onEdit={() => setEditing(p)} />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditing(p)}
                              aria-label={`Plan for ${p.name}`}
                              className="min-h-9 rounded-lg px-2 text-xs text-muted hover:bg-surface-2 hover:text-text"
                            >
                              + Plan
                            </button>
                          )}
                        </td>,
                      ].concat(
                        profileCols.map((c) => (
                          <td key={c.key} className="px-4 py-2.5 whitespace-nowrap text-muted">
                            <span
                              className={
                                c.key === 'nation' ? 'inline-flex items-center gap-1.5' : undefined
                              }
                            >
                              {c.key === 'nation' && <Flag nation={p.nation} />}
                              {c.key === 'positions' ? (
                                <PositionPills text={p.positions} className="flex-nowrap" />
                              ) : c.key === 'height_cm' && p.height_cm ? (
                                `${p.height_cm} cm`
                              ) : STAR_KEYS.has(c.key) ? (
                                (p.extra[c.label] ?? '–')
                              ) : (
                                (c.get(p) ?? '–')
                              )}
                            </span>
                          </td>
                        )),
                      )
                    ) : (
                      sections.flatMap((s) =>
                        s.attributes.map((a, i) => (
                          <td
                            key={a}
                            className={clsx(
                              'px-1.5 py-2.5 text-center font-semibold',
                              i === 0 && 'border-l-2 border-border',
                              attrColor(p.attributes[a]),
                            )}
                          >
                            <span>{formatAttr(p.attributes[a])}</span>
                          </td>
                        )),
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {players.length === 0 && (
              <p className="bg-surface px-4 py-6 text-center text-sm text-muted">
                No {view === 'attributes' ? role : 'players'} match.
              </p>
            )}
            {extraView && extraCols.length === 0 && players.length > 0 && (
              <p className="bg-surface px-4 py-6 text-center text-sm text-muted">
                No {extraView.label.toLowerCase()} data yet.{' '}
                <Link to="/import" className="text-accent underline">
                  Import
                </Link>{' '}
                an FM {extraView.label.toLowerCase()} view.
              </p>
            )}
          </div>
        </>
      )}
    </>
  )
}
