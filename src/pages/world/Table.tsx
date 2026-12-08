import { clsx } from 'clsx'
import { CopyName } from '../../components/CopyName'
import { CaChange } from '../../components/CaSwings'
import { formatMetric } from '../../world/stats'
import { ClubCrest, Face, Flag } from '../../components/Pictures'
import { PositionPills } from '../../components/PositionPills'
import { Link } from 'react-router-dom'
import { attrColor, scoreTextColor } from '../../lib/attributes'
import { scoreColor } from '../../lib/roleFit'
import { eur } from '../../lib/money'
import { type SortCol } from './shared'
import { SortTh } from './SortTh'

import type { WorldResults, WorldUrlState } from './hooks'
import type { WorldView } from './view'

export function WorldTable({ s, r, v }: { s: WorldUrlState; r: WorldResults; v: WorldView }) {
  const { layout, like, cells, preview, setPreview } = s
  const { caDiff, metric, extraValue, colLabel, profile, shownCols, role, pctOf } = r
  const { toggleSort, sortIcon, shown, leagueCell, config } = v
  return (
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
              label={'Overall'}
              icon={sortIcon('ovr')}
              onClick={(shift) => toggleSort('ovr', shift)}
            />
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
          {shown.map(({ row, score, stat, level, prof, like: sim, ovr }) => (
            <tr
              key={row[0]}
              onClick={(e) => !(e.target as HTMLElement).closest('a,button') && setPreview(row[0])}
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
                      <span className={clsx('font-semibold', scoreTextColor(score))}>{score}</span>
                    </span>
                  )}
                </td>
              )}
              <td className="px-3 py-2">
                {ovr === null ? (
                  <span className="text-muted">–</span>
                ) : (
                  <span className={clsx('font-semibold', scoreTextColor(ovr))}>{ovr}</span>
                )}
              </td>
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
              {config.showHidden && (
                <td className="px-3 py-2 whitespace-nowrap">
                  {row[9] ?? '–'}
                  {/* CA swing since the season picked in Filters, small like the profile's +1 marks */}
                  {!!caDiff(row) && (
                    <CaChange
                      diff={caDiff(row)!}
                      className="ml-0.5 align-super text-[9px] font-normal"
                    />
                  )}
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
  )
}
