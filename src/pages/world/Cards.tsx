import { clsx } from 'clsx'
import { PlayerCard } from '../../components/PlayerCard'
import { formatMetric } from '../../world/stats'
import { ClubCrest, Flag } from '../../components/Pictures'
import { attrColor, scoreTextColor } from '../../lib/attributes'
import { eur } from '../../lib/money'

import type { WorldResults, WorldUrlState } from './hooks'
import type { WorldView } from './view'

export function WorldCards({ s, r, v }: { s: WorldUrlState; r: WorldResults; v: WorldView }) {
  const { layout, cells } = s
  const { metric, extraValue, colLabel, profile, shownCols, role, pctOf } = r
  const { shown, leagueCell, config } = v
  const { pictures } = config
  return (
    <ul
      className={clsx(
        'grid grid-cols-[minmax(0,1fr)] gap-2 md:hidden',
        layout === 'table' && 'hidden',
      )}
    >
      {shown.map(({ row, score, stat, level, prof, like: sim, ovr }) => (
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
              </>
            }
            positions={row[7]}
            meta={
              <>
                <span>
                  <Flag nation={row[3]} className="h-3.5" />
                  {row[2] != null && <span>{row[2]} yrs</span>}
                </span>
                <span>
                  {row[5] ? (
                    pictures.enabled ? (
                      <ClubCrest id={row[23]} title={row[5]} className="size-5 shrink-0" />
                    ) : (
                      <span className="min-w-0 truncate">{row[5]}</span>
                    )
                  ) : (
                    <span>Free agent</span>
                  )}
                  {row[28] != null && (
                    <>
                      <span className="h-3.5 w-px shrink-0 bg-border" />
                      {leagueCell(row, level, true)}
                    </>
                  )}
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
              {
                label: 'Overall',
                value:
                  ovr !== null ? (
                    <span className={clsx('font-semibold', scoreTextColor(ovr))}>{ovr}</span>
                  ) : (
                    '–'
                  ),
              },
              { label: 'Value', value: eur(row[11]) },
              ...(config.showHidden
                ? [{ label: 'CA/PA', value: row[9] ? `${row[9]}/${row[10] ?? '–'}` : '–' }]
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
  )
}
