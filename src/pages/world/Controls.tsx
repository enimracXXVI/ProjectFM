import { clsx } from 'clsx'
import { profileFitsRole } from '../../world/profiles'
import { PickList } from '../../components/PickList'
import { CheckList } from '../../components/CheckList'
import { MobileOptions } from '../../components/MobileOptions'
import { seasonText } from '../../data/seasons'
import { METRICS, STAT_KINDS, type StatKind } from '../../world/stats'
import { Download } from 'lucide-react'
import { SearchInput } from '../../components/TextInput'
import {
  BarButton,
  FilterChips,
  MenuToggle,
  Popover,
  Segmented,
} from '../../components/filters/FilterBar'
import { ColumnSets } from '../../components/world/ColumnSets'
import { PAGE, input } from './shared'

import type { WorldResults, WorldUrlState } from './hooks'
import type { WorldView } from './view'

export function WorldControls({ s, r, v }: { s: WorldUrlState; r: WorldResults; v: WorldView }) {
  const {
    nameField,
    layout,
    setLayout,
    women,
    roleId,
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
    setSorts,
    exporting,
    setLimit,
    autoCols,
    setAutoCols,
    roleCols,
    setRoleCols,
    cells,
    setCells,
  } = s
  const {
    seasons,
    setPickedSeason,
    statsSeason,
    wantStats,
    statsLoading,
    metric,
    columnOptions,
    profile,
    rankRole,
    shownCols,
    setShownCols,
    role,
    results,
  } = r
  const { exportCsv, pickRole, filterDefs, config, data } = v
  return (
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
                  ...(role ? config.statProfiles.filter((p) => profileFitsRole(p, role.name)) : []),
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
  )
}
