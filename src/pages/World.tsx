import { worldFilterDefs } from './world/filters'
import { useWorldResults, useWorldUrlState } from './world/hooks'
import { clsx } from 'clsx'
import { CopyName } from '../components/CopyName'
import { profileFitsRole } from '../world/profiles'
import { PickList } from '../components/PickList'
import { CheckList } from '../components/CheckList'
import { leagueName, levelOf } from '../world/leagues'
import { CaChange } from '../components/CaSwings'
import { MobileOptions } from '../components/MobileOptions'
import { PlayerCard } from '../components/PlayerCard'
import { seasonText } from '../data/seasons'
import {
  METRICS,
  STAT_KINDS,
  formatMetric,
  metricValue,
  statsIndex,
  type StatKind,
} from '../world/stats'
import { ClubCrest, Face, Flag } from '../components/Pictures'
import { PositionPills } from '../components/PositionPills'
import { ChevronDown, ChevronUp, Download } from 'lucide-react'
import { downloadCsv, toCsv } from '../lib/csv'
import { loadSeasonStats } from '../world/storage'
import { SearchInput } from '../components/TextInput'
import {
  BarButton,
  FilterChips,
  MenuToggle,
  Popover,
  Segmented,
} from '../components/filters/FilterBar'
import { ColumnSets } from '../components/world/ColumnSets'
import { PlayerPreview } from '../components/world/PlayerPreview'
import { positionCode } from '../lib/positionOrder'
import { Link } from 'react-router-dom'
import { PageHeader, ImportButton, Placeholder } from '../components/ui'
import { useCurrentCareer } from '../lib/career'
import { usePlayers } from '../data/hooks'
import { useConfig } from '../lib/config'
import { attrColor, scoreTextColor } from '../lib/attributes'
import { scoreColor } from '../lib/roleFit'
import { useWorld } from '../world/hooks'
import { EUR_PER_GBP, eur } from '../lib/money'
import { type WorldRow } from '../world/world'
import { PAGE, input, type SortCol, defaultSort } from './world/shared'
import { SortTh } from './world/SortTh'

export function World() {
  const career = useCurrentCareer()
  const { data: squadPlayers } = usePlayers(career.id)
  const mySquad = (squadPlayers ?? [])
    .filter((p) => p.in_squad && p.fm_uid != null)
    .sort((a, b) => a.name.localeCompare(b.name))
  const config = useConfig()
  const { data, isPending, error } = useWorld(career.id)

  const urlState = useWorldUrlState()
  const {
    nameField,
    layout,
    setLayout,
    setPositions,
    women,
    roleId,
    setRoleId,
    hideMine,
    setHideMine,
    statKey,
    setStatKey,
    profileId,
    setProfileId,
    statKind,
    setStatKind,
    cols,
    setCols,
    weigh,
    setWeigh,
    setBetter,
    like,
    sorts,
    setSorts,
    pick,
    exporting,
    setExporting,
    limit,
    setLimit,
    autoCols,
    setAutoCols,
    roleCols,
    setRoleCols,
    setHiddenAuto,
    cells,
    setCells,
    preview,
    setPreview,
  } = urlState
  const worldResults = useWorldResults(urlState, { career, config, data })
  const {
    filters,
    seasons,
    caThen,
    caDiff,
    setPickedSeason,
    statsSeason,
    wantStats,
    statsFile,
    statsLoading,
    stats,
    metric,
    extraValue,
    colLabel,
    columnOptions,
    profile,
    rankRole,
    shownCols,
    setShownCols,
    reg,
    role,
    results,
    pctOf,
  } = worldResults

  if (isPending)
    return (
      <>
        <PageHeader title="World" />
        <Placeholder>Opening the world database…</Placeholder>
      </>
    )
  if (error) return <Placeholder>{error.message}</Placeholder>
  if (!data)
    return (
      <>
        <PageHeader title="World" />
        <Placeholder action={<ImportButton />}>
          No world database yet. Import your FM save to fill it with every player in the game.
        </Placeholder>
      </>
    )

  const keys = sorts.length ? sorts : [defaultSort(profile, metric, role, like)]
  const toggleSort = (col: SortCol, shift = false) =>
    setSorts(
      pick(
        `sort:${col}`,
        shift,
        keys,
        (base) =>
          base.length === 1 && base[0].col === col
            ? [{ col, asc: !base[0].asc }]
            : [{ col, asc: col === 'name' }],
        (base) =>
          base.some((k) => k.col === col)
            ? base.map((k) => (k.col === col ? { col, asc: !k.asc } : k))
            : [...base, { col, asc: col === 'name' }],
      ),
    )
  const sortIcon = (col: SortCol) => {
    const i = keys.findIndex((k) => k.col === col)
    return i < 0
      ? null
      : { Icon: keys[i].asc ? ChevronUp : ChevronDown, order: keys.length > 1 ? i + 1 : null }
  }

  // Every matching player (not only the ones shown) with all season stats, for Excel
  const exportCsv = async () => {
    setExporting(true)
    try {
      const file =
        statsFile ?? (statsSeason !== null ? await loadSeasonStats(career.id, statsSeason) : null)
      const index = file ? statsIndex(file, filters.statKind) : null
      const header = [
        'Name',
        'Age',
        'Nation',
        'Club',
        'League',
        'Positions',
        'Women',
        'Youth/reserve team',
        ...(config.showHidden ? ['CA', 'PA'] : []),
        'Value (€)',
        'Wage (€ p/a)',
        'Expires',
        ...(role ? [role.name] : []),
        ...(profile ? [profile.name] : []),
        ...(metric ? [`${metric.label} (ranked)`] : []),
        ...(index ? METRICS.map((m) => m.label) : []),
      ]
      const rows = results.map((o) => {
        const r = o.row
        const s = index?.get(r[0])
        return [
          r[1],
          r[2],
          r[3],
          r[5],
          leagueText(r),
          r[7],
          r[30] === 1 ? 'Yes' : '',
          (r[31] ?? 0) > 0 ? 'Yes' : '',
          ...(config.showHidden ? [r[9], r[10]] : []),
          r[11] != null ? Math.round(r[11] * EUR_PER_GBP) : null,
          r[12] != null ? Math.round(r[12] * 52 * EUR_PER_GBP) : null,
          r[13],
          ...(role ? [o.score] : []),
          ...(profile ? [o.prof] : []),
          ...(metric ? [o.stat] : []),
          ...(index ? METRICS.map((m) => (s ? metricValue(s, m.key) : null)) : []),
        ]
      })
      const season =
        file && statsSeason !== null ? `-${seasonText(statsSeason).replace('/', '-')}` : ''
      downloadCsv(`world${season}.csv`, toCsv(header, rows, config.csv))
    } finally {
      setExporting(false)
    }
  }

  // Picking a role: its positions become the Position filter, and its stat profile (when one
  // fits and none is picked) the profile ranked by
  const pickRole = (id: string) => {
    setRoleId(id)
    setSorts([])
    setHiddenAuto([])
    const r = config.roles.find((x) => x.id === id)
    if (!r) return
    if (r.positions.length) setPositions(r.positions.map(positionCode))
    if (!profileId) {
      const fit = config.statProfiles.find((p) => profileFitsRole(p, r.name))
      if (fit) setProfileId(fit.id)
    }
  }

  const filterDefs = worldFilterDefs(urlState, worldResults, { config, data, mySquad })

  const shown = results.slice(0, limit)
  const leagueText = (row: WorldRow) =>
    row[28] != null
      ? leagueName(row[28], data.file.leagues?.[String(row[28])], config.competitions)
      : null
  const leagueCell = (row: WorldRow, level: ReturnType<typeof levelOf>) => (
    <span
      className="inline-flex max-w-56 items-center gap-1.5"
      title={(() => {
        const l = row[28] != null ? data.file.leagues?.[String(row[28])] : undefined
        const how = `${config.leagueLevel.strength}% squad strength (best ${config.leagueLevel.best}), ${100 - config.leagueLevel.strength}% reputation`
        if (level?.from === 'club')
          return `The save gives this club no league: its own level ${level.level} (${how})`
        return `League level ${level?.level ?? '–'} (${how}) · squad strength ${l?.strength ?? '–'} · reputation ${l?.rep != null ? Math.round(l.rep / 100) : '–'}`
      })()}
    >
      <span className="truncate">{leagueText(row) ?? '–'}</span>
      {row[30] === 1 && (
        <span className="shrink-0 rounded bg-pink-500/15 px-1 text-[10px] font-semibold text-pink-300">
          Women
        </span>
      )}
      {(row[31] ?? 0) > 0 && (
        <span className="shrink-0 rounded bg-sky-500/15 px-1 text-[10px] font-semibold text-sky-300">
          Youth/res.
        </span>
      )}
      {level && (
        <span className="shrink-0 tabular-nums">
          {level.from === 'club' ? '≈' : ''}
          {level.level}
        </span>
      )}
    </span>
  )

  return (
    <>
      <PageHeader
        title="World"
        count={
          results.length === data.file.rows.length
            ? results.length.toLocaleString()
            : `${results.length.toLocaleString()} of ${data.file.rows.length.toLocaleString()}`
        }
        info="Attributes are FM's exact values; money in € at FM's rate."
      />

      <section className="mb-4 grid gap-2">
        {/* One slim bar: search, ranking, filters, stats, view, columns, export */}
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            placeholder="Search name, then Enter"
            aria-label="Search name"
            {...nameField}
            onSearch={(v) => (nameField.onSearch(v), setLimit(PAGE))}
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-base sm:w-64 sm:flex-none md:text-sm"
          />
          <MobileOptions id="world" count={role || profile || metric ? 1 : 0}>
            <Popover
              title="Rank by"
              wide
              button={(open, toggle) => (
                <BarButton active={open || !!(role || profile || metric)} onClick={toggle}>
                  {role || profile || metric
                    ? `Rank: ${[role?.name, profile?.name, metric?.label].filter(Boolean).join(' · ')}`
                    : 'Rank by…'}
                </BarButton>
              )}
            >
              <div className="grid gap-3">
                <PickList
                  value={roleId}
                  placeholder="Role"
                  onChange={pickRole}
                  options={config.roles.map((r) => ({
                    value: r.id,
                    label: r.name,
                    group: r.phase === 'ip' ? 'In possession' : 'Out of possession',
                    detail: r.positions.join(', ') || '–',
                  }))}
                />
                <PickList
                  value={profileId}
                  placeholder="Stat profile"
                  onChange={(v) => (setProfileId(v), setSorts([]))}
                  options={[
                    ...(role
                      ? config.statProfiles.filter((p) => profileFitsRole(p, role.name))
                      : []),
                    ...config.statProfiles.filter((p) => !role || !profileFitsRole(p, role.name)),
                  ].map((p) => ({
                    value: p.id,
                    label: p.name,
                    group:
                      role && profileFitsRole(p, role.name)
                        ? `For ${role.name}`
                        : p.kind === 'role'
                          ? 'Roles'
                          : 'Positions',
                  }))}
                />
                <PickList
                  value={statKey}
                  placeholder="Stat"
                  onChange={(v) => (setStatKey(v), setSorts([]))}
                  options={METRICS.map((m) => ({ value: m.key, label: m.label, group: m.group }))}
                />
              </div>
            </Popover>
            <Popover
              title="Stats"
              button={(open, toggle) => (
                <BarButton active={open} onClick={toggle}>
                  Stats{statsSeason !== null ? ` ${seasonText(statsSeason)}` : ''} ·{' '}
                  {STAT_KINDS.find(([k]) => k === statKind)?.[1] ?? statKind}
                </BarButton>
              )}
            >
              <div className="grid gap-3 text-sm">
                <label className="grid gap-1 text-xs text-muted">
                  Season
                  <select
                    value={statsSeason ?? ''}
                    onChange={(e) => setPickedSeason(Number(e.target.value))}
                    className={`${input} w-36`}
                    disabled={!seasons?.length}
                  >
                    {(seasons ?? []).map((y) => (
                      <option key={y} value={y}>
                        {seasonText(y)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs text-muted">
                  Competitions
                  <select
                    value={statKind}
                    onChange={(e) => setStatKind(e.target.value as StatKind)}
                    className={input}
                  >
                    {STAT_KINDS.map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </Popover>
            <Popover
              title="View"
              button={(open, toggle) => (
                <BarButton active={open} onClick={toggle}>
                  View
                </BarButton>
              )}
            >
              <div className="grid gap-1">
                <MenuToggle checked={hideMine} onChange={setHideMine}>
                  Hide my club
                </MenuToggle>
                <MenuToggle
                  checked={weigh}
                  onChange={setWeigh}
                  hint="Scores and stats count for less in weaker leagues"
                >
                  Weigh by level
                </MenuToggle>
              </div>
            </Popover>
            <Popover
              title="Columns"
              wide
              align="right"
              button={(open, toggle) => (
                <BarButton active={open} onClick={toggle}>
                  Columns{shownCols.length ? ` (${shownCols.length})` : ''}
                </BarButton>
              )}
            >
              <div className="grid gap-3">
                <CheckList
                  inline
                  value={shownCols}
                  placeholder="Columns"
                  onChange={setShownCols}
                  options={columnOptions}
                />
                {rankRole && (
                  <MenuToggle checked={roleCols} onChange={setRoleCols}>
                    {rankRole.name} key and preferred attributes as columns
                  </MenuToggle>
                )}
                {profile && (
                  <MenuToggle checked={autoCols} onChange={setAutoCols}>
                    {profile.name} figures as columns
                  </MenuToggle>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted">Stat cells</span>
                  <Segmented
                    label="Stat cells"
                    value={cells}
                    onChange={setCells}
                    options={[
                      ['value', 'Values'],
                      ['pct', 'Percentiles'],
                    ]}
                  />
                </div>
                <ColumnSets cols={cols} onApply={setCols} />
              </div>
            </Popover>
            <span className="ml-auto">
              <BarButton
                caret={false}
                onClick={() => void exportCsv()}
                title="Every player matching the filters, in this order, with every stat of the season and competitions picked under Stats"
                icon={<Download className="size-4" aria-hidden />}
              >
                {exporting ? 'Exporting…' : 'Export CSV'}
              </BarButton>
            </span>
            {/* Phones: cards or table */}
            <div
              className="flex w-fit rounded-lg border border-border p-0.5 md:hidden"
              role="group"
              aria-label="Layout"
            >
              {(
                [
                  ['cards', 'Cards'],
                  ['table', 'Table'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={layout === v}
                  onClick={() => setLayout(v)}
                  className={clsx(
                    'min-h-10 rounded-md px-3 text-sm',
                    layout === v ? 'bg-surface-2 text-text' : 'text-muted',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </MobileOptions>
        </div>

        <FilterChips filters={filterDefs} count={`${results.length.toLocaleString()} players`} />

        {wantStats && statsSeason !== null && statsLoading && (
          <p className="text-xs text-muted">Opening the season stats…</p>
        )}
        {!women && (data?.file.meta.reader ?? 0) < 26 && (
          <p className="text-xs text-amber-300">
            Import your save again to tell women’s clubs apart.
          </p>
        )}
      </section>

      <ul
        className={clsx(
          'grid grid-cols-[minmax(0,1fr)] gap-2 md:hidden',
          layout === 'table' && 'hidden',
        )}
      >
        {shown.map(({ row, score, stat, prof, like: sim }) => (
          <li key={row[0]}>
            <PlayerCard
              to={`/world/${row[0]}`}
              faceId={row[0]}
              name={row[1]}
              right={
                <>
                  {score !== null && (
                    <span className="font-semibold tabular-nums" title={role?.name}>
                      {score}
                    </span>
                  )}
                  {prof !== null && (
                    <span
                      className={clsx('font-semibold tabular-nums', scoreTextColor(prof))}
                      title={profile?.name}
                    >
                      {prof}
                    </span>
                  )}
                  {metric && (
                    <span className="font-semibold tabular-nums" title={metric.label}>
                      {formatMetric(metric.key, stat)}
                    </span>
                  )}
                  <span className="text-muted">{row[2]}</span>
                </>
              }
              meta={
                <>
                  <PositionPills text={row[7]} />
                  <span className="inline-flex items-center gap-1">
                    <Flag nation={row[3]} />
                    {row[3]}
                  </span>
                  <span className="min-w-0 truncate">
                    {[row[5] ?? 'Free agent', leagueText(row)].filter(Boolean).join(' · ')}
                  </span>
                </>
              }
              figures={[
                ...(sim !== null
                  ? [
                      {
                        label: 'Similar',
                        value: (
                          <span className={clsx('font-semibold', scoreTextColor(sim))}>{sim}</span>
                        ),
                      },
                    ]
                  : []),
                { label: 'Value', value: eur(row[11]) },
                ...(config.showHidden && row[9]
                  ? [{ label: 'CA/PA', value: `${row[9]}/${row[10]}` }]
                  : []),
                ...(caThen && caDiff(row) !== null
                  ? [
                      {
                        label: `CA since ${caThen.start ? 'start' : 'end'} ${seasonText(caThen.season)}`,
                        value: <CaChange diff={caDiff(row)!} />,
                      },
                    ]
                  : []),
                ...shownCols.slice(0, 10).map((c) => {
                  const v = extraValue(row, c)
                  const isStat = c.startsWith('s:')
                  const pct = isStat && v !== null && pctOf ? pctOf(c, v) : null
                  return {
                    label: colLabel(c),
                    value:
                      v === null
                        ? '–'
                        : isStat
                          ? cells === 'pct' && pct !== null
                            ? pct
                            : formatMetric(c.slice(2), v)
                          : v,
                    className: clsx(
                      c.startsWith('a:') && v !== null && attrColor(v),
                      pct !== null && scoreTextColor(pct),
                    ),
                    title: isStat && v !== null ? formatMetric(c.slice(2), v) : undefined,
                  }
                }),
              ]}
            />
          </li>
        ))}
      </ul>

      {/* Tablet / desktop */}
      <div
        className={clsx(
          'overflow-x-auto rounded-xl border border-border md:block',
          layout === 'table' ? 'block' : 'hidden',
        )}
      >
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-[2] bg-surface-2 text-left text-xs tracking-wide text-muted">
            <tr>
              <SortTh
                label={'Player'}
                icon={sortIcon('name')}
                onClick={(shift) => toggleSort('name', shift)}
                className="sticky left-0 z-[1] bg-surface-2 px-2 shadow-[inset_-1px_0_0_var(--color-border)] md:px-4"
              />
              {!!like && (
                <SortTh
                  label={'Similar'}
                  icon={sortIcon('like')}
                  onClick={(shift) => toggleSort('like', shift)}
                />
              )}
              {profile && (
                <SortTh
                  label={profile.name}
                  icon={sortIcon('profile')}
                  onClick={(shift) => toggleSort('profile', shift)}
                />
              )}
              {metric && (
                <SortTh
                  label={metric.label}
                  icon={sortIcon('stat')}
                  onClick={(shift) => toggleSort('stat', shift)}
                />
              )}
              {role && (
                <SortTh
                  label={role.name}
                  icon={sortIcon('role')}
                  onClick={(shift) => toggleSort('role', shift)}
                />
              )}
              <SortTh
                label={'Age'}
                icon={sortIcon('age')}
                onClick={(shift) => toggleSort('age', shift)}
              />
              <th className="px-3 uppercase">Position</th>
              <th className="px-3 uppercase">Nation</th>
              <th className="px-3 uppercase">Club</th>
              <SortTh
                label={'League'}
                icon={sortIcon('level')}
                onClick={(shift) => toggleSort('level', shift)}
              />
              {config.showHidden && (
                <SortTh
                  label={'CA'}
                  icon={sortIcon('ca')}
                  onClick={(shift) => toggleSort('ca', shift)}
                />
              )}
              {caThen && (
                <SortTh
                  label={'CA ±'}
                  icon={sortIcon('cad')}
                  onClick={(shift) => toggleSort('cad', shift)}
                />
              )}
              {config.showHidden && (
                <SortTh
                  label={'PA'}
                  icon={sortIcon('pa')}
                  onClick={(shift) => toggleSort('pa', shift)}
                />
              )}
              <SortTh
                label={'Value'}
                icon={sortIcon('value')}
                onClick={(shift) => toggleSort('value', shift)}
              />
              {shownCols.map((c) => (
                <SortTh
                  key={c}
                  label={colLabel(c)}
                  icon={sortIcon(c as SortCol)}
                  onClick={(shift) => toggleSort(c as SortCol, shift)}
                />
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-surface tabular-nums">
            {shown.map(({ row, score, stat, level, prof, like: sim }) => (
              <tr
                key={row[0]}
                onClick={(e) =>
                  !(e.target as HTMLElement).closest('a,button') && setPreview(row[0])
                }
                className={clsx(
                  'group cursor-pointer hover:bg-surface-2',
                  preview === row[0] && 'bg-surface-2',
                )}
              >
                <td className="sticky left-0 z-[1] bg-surface px-2 py-2 whitespace-nowrap shadow-[inset_-1px_0_0_var(--color-border)] group-hover:bg-surface-2 md:px-4">
                  <span className="inline-flex items-center gap-1">
                    <Link
                      to={`/world/${row[0]}`}
                      className="inline-flex items-center gap-2 font-medium hover:text-accent"
                    >
                      <Face id={row[0]} className="size-6 shrink-0" />
                      {/* Phones: a short name column, so the figures beside it can be seen */}
                      <span className="max-w-[7.5rem] truncate md:max-w-none">{row[1]}</span>
                    </Link>
                    <span className="hidden md:contents">
                      <CopyName name={row[1]} />
                    </span>
                  </span>
                </td>
                {!!like && (
                  <td className="px-3 py-2">
                    {sim === null ? (
                      <span className="text-muted">–</span>
                    ) : (
                      <span className={clsx('font-semibold', scoreTextColor(sim))}>{sim}</span>
                    )}
                  </td>
                )}
                {profile && (
                  <td className="px-3 py-2">
                    {prof === null ? (
                      <span className="text-muted">–</span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-block h-1.5 w-12 overflow-hidden rounded-full bg-surface-2">
                          <span
                            className={clsx('block h-full rounded-full', scoreColor(prof))}
                            style={{ width: `${prof}%` }}
                          />
                        </span>
                        <span className={clsx('font-semibold', scoreTextColor(prof))}>{prof}</span>
                      </span>
                    )}
                  </td>
                )}
                {metric && (
                  <td className="px-3 py-2 font-semibold">{formatMetric(metric.key, stat)}</td>
                )}
                {role && (
                  <td className="px-3 py-2">
                    {score === null ? (
                      <span className="text-muted">–</span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-block h-1.5 w-12 overflow-hidden rounded-full bg-surface-2">
                          <span
                            className={clsx('block h-full rounded-full', scoreColor(score))}
                            style={{ width: `${score}%` }}
                          />
                        </span>
                        <span className={clsx('font-semibold', scoreTextColor(score))}>
                          {score}
                        </span>
                      </span>
                    )}
                  </td>
                )}
                <td className="px-3 py-2">{row[2] ?? '–'}</td>
                <td className="px-3 py-2">
                  <PositionPills text={row[7]} className="flex-nowrap" />
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Flag nation={row[3]} />
                    {row[3] ?? '–'}
                  </span>
                </td>
                <td className="max-w-56 truncate px-3 py-2 text-muted" title={row[6] ?? undefined}>
                  <span className="inline-flex items-center gap-1.5">
                    <ClubCrest id={row[23]} />
                    {row[5] ?? 'Free agent'}
                  </span>
                </td>
                <td className="max-w-56 px-3 py-2 whitespace-nowrap text-muted">
                  {leagueCell(row, level)}
                </td>
                {config.showHidden && <td className="px-3 py-2">{row[9] ?? '–'}</td>}
                {caThen && (
                  <td className="px-3 py-2">
                    {caDiff(row) === null ? '–' : <CaChange diff={caDiff(row)!} />}
                  </td>
                )}
                {config.showHidden && <td className="px-3 py-2">{row[10] ?? '–'}</td>}
                <td className="px-3 py-2 whitespace-nowrap">{eur(row[11])}</td>
                {shownCols.map((c) => {
                  const v = extraValue(row, c)
                  const stat = c.startsWith('s:')
                  const pct = stat && v !== null && pctOf ? pctOf(c, v) : null
                  return (
                    <td
                      key={c}
                      title={
                        stat && v !== null
                          ? `${formatMetric(c.slice(2), v)}${pct !== null ? ` · ${pct}th percentile of the players listed` : ''}`
                          : undefined
                      }
                      className={clsx(
                        'px-3 py-2 text-center',
                        c.startsWith('a:') && v !== null && attrColor(v),
                        pct !== null && clsx('font-semibold', scoreTextColor(pct)),
                      )}
                    >
                      {v === null
                        ? '–'
                        : stat
                          ? cells === 'pct' && pct !== null
                            ? pct
                            : formatMetric(c.slice(2), v)
                          : v}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {results.length > limit && (
        <button
          type="button"
          onClick={() => setLimit(limit + PAGE)}
          className="mt-3 min-h-11 w-full rounded-lg border border-border text-sm font-semibold hover:bg-surface-2"
        >
          Show more ({(results.length - limit).toLocaleString()} left)
        </button>
      )}
      {preview !== null &&
        (() => {
          const row = data.file.rows.find((r) => r[0] === preview)
          return row ? (
            <PlayerPreview
              row={row}
              file={data.file}
              stats={stats}
              reg={reg}
              seasonLabel={statsSeason !== null ? seasonText(statsSeason) : null}
              profileId={filters.profileId || null}
              leagueText={leagueText(row)}
              onClose={() => setPreview(null)}
              onFindBetter={(id) => {
                setProfileId(id)
                setBetter(row[0])
                setSorts([])
                setPreview(null)
              }}
            />
          ) : null
        })()}
    </>
  )
}
