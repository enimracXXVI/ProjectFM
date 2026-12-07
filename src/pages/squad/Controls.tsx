import { clsx } from 'clsx'
import { MobileOptions } from '../../components/MobileOptions'
import { seasonText } from '../../data/seasons'
import { Link } from 'react-router-dom'
import { BarButton, FilterChips, Popover } from '../../components/filters/FilterBar'
import { SearchInput } from '../../components/TextInput'
import { type View, VIEW_LABELS, SQUAD_LINKS } from './columns'
import { Segmented } from './parts'

import type { SquadState } from './useSquad'

export function SquadControls({ s }: { s: SquadState }) {
  const {
    career,
    config,
    season,
    setSeason,
    view,
    setView,
    layout,
    setLayout,
    role,
    setRole,
    filterField,
    setSorts,
    setRoleId,
    selectedRole,
    players,
    filterDefs,
    seasonOptions,
  } = s
  return (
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
                  {view === 'attributes' ? ` · ${role === 'goalkeepers' ? 'GK' : 'Outfield'}` : ''}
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
  )
}
