import { clsx } from 'clsx'
import { useUrlState, oneOf } from '../lib/urlState'
import { matchStats, teamMatchStats, type StatRow } from '../competitions/matchStats'
import type { RawTeamStats, TeamStats } from '../competitions/types'
import { Card } from './ui'

/** Team stats side by side, with bars and FM's two tabs (Key Stats, Advanced Stats). */
export function MatchStatsCard({
  home,
  away,
  homeTeam,
  awayTeam,
  homeName,
  awayName,
}: {
  home?: RawTeamStats | null
  away?: RawTeamStats | null
  homeTeam?: TeamStats | null
  awayTeam?: TeamStats | null
  homeName: string
  awayName: string
}) {
  const [tab, setTab] = useUrlState<'key' | 'advanced'>(
    'stats',
    'key',
    oneOf({ key: true, advanced: true }),
  )
  const named = homeTeam && awayTeam ? teamMatchStats(homeTeam, awayTeam) : null
  const rows: StatRow[] = named ? named[tab] : home && away ? matchStats(home, away) : []
  if (!rows.length) return null
  const show = (v: number, f?: 'pct' | 'dec') =>
    f === 'pct' ? `${v}%` : f === 'dec' ? v.toFixed(2) : String(v)
  return (
    <Card className="rounded-2xl">
      <div className="mb-3 flex items-center justify-between gap-2 font-semibold">
        <span className="min-w-0 truncate text-sky-300">{homeName}</span>
        {named ? (
          <span className="flex shrink-0 gap-1 text-sm" role="tablist">
            {(
              [
                ['key', 'Key stats'],
                ['advanced', 'Advanced'],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={clsx(
                  'min-h-9 rounded-lg px-2',
                  tab === t ? 'bg-surface-2 text-text' : 'font-normal text-muted hover:text-text',
                )}
              >
                {label}
              </button>
            ))}
          </span>
        ) : (
          <span className="text-sm text-muted">Match stats</span>
        )}
        <span className="min-w-0 truncate text-right text-rose-300">{awayName}</span>
      </div>
      <ul className="grid gap-2.5">
        {rows.map((r) => {
          const total = r.home + r.away
          const hw = total > 0 ? (r.home / total) * 100 : 0
          const aw = total > 0 ? (r.away / total) * 100 : 0
          const lead = r.home === r.away ? null : r.home > r.away ? 0 : 1
          return (
            <li key={r.label}>
              <div className="flex items-baseline justify-between gap-2 text-sm tabular-nums">
                <span className={clsx('font-semibold', lead === 0 ? 'text-sky-300' : 'text-muted')}>
                  {r.homeText ?? show(r.home, r.format)}
                </span>
                <span className="text-center text-xs text-muted">{r.label}</span>
                <span
                  className={clsx('font-semibold', lead === 1 ? 'text-rose-300' : 'text-muted')}
                >
                  {r.awayText ?? show(r.away, r.format)}
                </span>
              </div>
              <div className="mt-1 grid h-1.5 grid-cols-2 gap-1">
                <span className="flex justify-end overflow-hidden rounded-full bg-surface-2">
                  <span
                    className={clsx('rounded-full', lead === 0 ? 'bg-sky-400' : 'bg-sky-400/40')}
                    style={{ width: `${hw}%` }}
                  />
                </span>
                <span className="overflow-hidden rounded-full bg-surface-2">
                  <span
                    className={clsx(
                      'block h-full rounded-full',
                      lead === 1 ? 'bg-rose-400' : 'bg-rose-400/40',
                    )}
                    style={{ width: `${aw}%` }}
                  />
                </span>
              </div>
            </li>
          )
        })}
      </ul>
      {!named && (
        <p className="mt-3 text-xs text-muted">
          Import your save again to see every stat of FM’s match stats screen.
        </p>
      )}
    </Card>
  )
}
