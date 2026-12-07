import { clsx } from 'clsx'
import { CaChange } from '../../components/CaSwings'
import { PlayerCard } from '../../components/PlayerCard'
import { seasonText } from '../../data/seasons'
import { formatMetric } from '../../world/stats'
import { Flag } from '../../components/Pictures'
import { PositionPills } from '../../components/PositionPills'
import { attrColor, scoreTextColor } from '../../lib/attributes'
import { eur } from '../../lib/money'

import type { WorldResults, WorldUrlState } from './hooks'
import type { WorldView } from './view'

export function WorldCards({ s, r, v }: { s: WorldUrlState; r: WorldResults; v: WorldView }) {
  const { layout, cells } = s
  const { caThen, caDiff, metric, extraValue, colLabel, profile, shownCols, role, pctOf } = r
  const { shown, leagueText, config } = v
  return (
    <ul
      className={clsx(
        'grid grid-cols-[minmax(0,1fr)] gap-2 md:hidden',
        layout === 'table' && 'hidden',
      )}
    >
      {shown.map(({ row, score, stat, prof, like: sim, ovr }) => (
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
            meta={
              <>
                <PositionPills text={row[7]} />
                <span className="inline-flex items-center gap-1">
                  <Flag nation={row[3]} />
                  {row[3]}
                </span>
                <span>{row[2]} yrs</span>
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
              ...(ovr !== null
                ? [
                    {
                      label: 'Overall',
                      value: (
                        <span className={clsx('font-semibold', scoreTextColor(ovr))}>{ovr}</span>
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
  )
}
