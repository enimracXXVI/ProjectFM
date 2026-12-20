import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { clsx } from 'clsx'
import { AnalysisCard } from '../../components/analysis/parts'
import { ClubCrest, Face } from '../../components/Pictures'
import { Emblem } from '../../components/Emblem'
import { PositionPills } from '../../components/PositionPills'
import { SMALL_FLAG } from '../competitionParts'
import { levelBadge } from '../world/view'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { eur } from '../../lib/money'
import { seasonText } from '../../data/seasons'
import { levelOf } from '../../world/leagues'
import { useSeasonStats, useStatsSeasons, useWorld } from '../../world/hooks'
import type { WorldRow } from '../../world/world'
import type { PlayerRow } from '../../data/db'
import { statsAtClub, type ClubStats } from './whereNow'

interface Line {
  p: PlayerRow
  row: WorldRow | null
  stats: ClubStats | null
}

/** Players who left the club, where they play now: club, league, season at that club, value. */
export function LeftPlayers({ players }: { players: PlayerRow[] }) {
  const career = useCurrentCareer()
  const config = useConfig()
  const { data: world, isPending } = useWorld(career.id)
  const { data: seasons } = useStatsSeasons(career.id)
  const season = seasons?.[0] ?? null
  const { data: stats } = useSeasonStats(career.id, season)
  const lines = useMemo(() => {
    const byId = new Map((world?.file.rows ?? []).map((r) => [r[0], r]))
    return players
      .map((p): Line => {
        const row = p.fm_uid != null ? (byId.get(p.fm_uid) ?? null) : null
        return { p, row, stats: row ? statsAtClub(stats, row[0], row[23] ?? null) : null }
      })
      .sort((a, b) => (b.row?.[11] ?? -1) - (a.row?.[11] ?? -1))
  }, [players, world, stats])

  const club = (row: WorldRow | null) =>
    !row ? (
      <span className="text-muted" title="Not found in the last save imported">
        Not in the save
      </span>
    ) : (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <ClubCrest id={row[23]} />
        <span className="truncate">{row[5] ?? 'Free agent'}</span>
      </span>
    )
  const league = (row: WorldRow | null) => {
    if (!row || row[28] == null) return <span className="text-muted">–</span>
    const info = world?.file.leagues?.[String(row[28])]
    const level = levelOf(row, world?.file.leagues, world?.file.clubLevels)
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <Emblem kind="flag" id={info?.nation ?? null} className={SMALL_FLAG} fallback />
        <Emblem kind="comp" id={row[28]} className="size-4 shrink-0 object-contain" fallback />
        <span className="truncate">
          {config.competitions[String(row[28])]?.name || info?.name || `#${row[28]}`}
        </span>
        {level && (
          <span
            className={clsx(
              'shrink-0 rounded px-1.5 text-[11px] leading-5 font-semibold tabular-nums',
              levelBadge(level.level),
            )}
          >
            {level.from === 'club' ? '≈' : ''}
            {level.level}
          </span>
        )}
      </span>
    )
  }
  const num = (s: ClubStats | null, k: 'apps' | 'goals' | 'assists') => (
    <span
      className={clsx('tabular-nums', s?.scope === 'league' && 'text-amber-200')}
      title={
        s?.scope === 'league'
          ? 'League games only: he also played for another club this season'
          : undefined
      }
    >
      {s ? s[k] : '–'}
    </span>
  )
  const name = (p: PlayerRow) => (
    <Link
      to={`/squad/${p.id}`}
      className="inline-flex min-w-0 items-center gap-2 font-medium hover:text-accent"
    >
      <Face
        id={p.fm_uid}
        className="size-7 shrink-0 rounded-full bg-surface-2 ring-1 ring-white/10"
      />
      <span className="truncate">{p.name}</span>
    </Link>
  )
  const info: ReactNode = (
    <>
      Where your former players are in the last save imported. Apps, goals and assists are this
      season{season !== null ? ` (${seasonText(season)})` : ''} at the club he plays for now. In
      amber: he also played for another club this season (yours too), so only his league games at
      the new club count.
    </>
  )

  return (
    <AnalysisCard title={`Players who left (${players.length})`} info={info} className="mt-4">
      {isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !world ? (
        <p className="text-sm text-muted">Import a save to see where they play now.</p>
      ) : (
        <>
          {/* Phones: one card each */}
          <ul className="grid gap-2 md:hidden">
            {lines.map(({ p, row, stats: s }) => (
              <li key={p.id} className="grid gap-1.5 rounded-lg bg-surface-2/60 p-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  {name(p)}
                  <span className="shrink-0 font-semibold tabular-nums">{eur(row?.[11])}</span>
                </div>
                <div className="grid gap-1 text-muted">
                  {club(row)}
                  {league(row)}
                </div>
                <div className="flex gap-4 text-xs text-muted">
                  <span>Apps {num(s, 'apps')}</span>
                  <span>Goals {num(s, 'goals')}</span>
                  <span>Assists {num(s, 'assists')}</span>
                </div>
              </li>
            ))}
          </ul>
          {/* Tablet / desktop: a table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Player</th>
                  <th className="px-2 py-1.5 font-medium">Position</th>
                  <th className="px-2 py-1.5 font-medium">Club</th>
                  <th className="px-2 py-1.5 font-medium">League</th>
                  <th className="px-2 py-1.5 text-right font-medium">Apps</th>
                  <th className="px-2 py-1.5 text-right font-medium">Goals</th>
                  <th className="px-2 py-1.5 text-right font-medium">Assists</th>
                  <th className="px-2 py-1.5 text-right font-medium">Value</th>
                </tr>
              </thead>
              <tbody>
                {lines.map(({ p, row, stats: s }) => (
                  <tr key={p.id} className="border-t border-border hover:bg-surface-2">
                    <td className="max-w-56 px-2 py-2">{name(p)}</td>
                    <td className="px-2 py-2">
                      <PositionPills text={row?.[7] ?? p.positions} className="flex-nowrap" />
                    </td>
                    <td className="max-w-56 px-2 py-2 text-muted">{club(row)}</td>
                    <td className="max-w-64 px-2 py-2 text-muted">{league(row)}</td>
                    <td className="px-2 py-2 text-right">{num(s, 'apps')}</td>
                    <td className="px-2 py-2 text-right">{num(s, 'goals')}</td>
                    <td className="px-2 py-2 text-right">{num(s, 'assists')}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">{eur(row?.[11])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AnalysisCard>
  )
}
