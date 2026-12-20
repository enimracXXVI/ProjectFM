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
import { TEXT, useUrlState } from '../../lib/urlState'
import { ChevronDown, ChevronUp } from 'lucide-react'

type Key = 'name' | 'club' | 'league' | 'ca' | 'pa' | 'apps' | 'goals' | 'assists' | 'value'
const COLS: [Key, string][] = [
  ['name', 'Player'],
  ['club', 'Club'],
  ['league', 'League'],
  ['ca', 'CA'],
  ['pa', 'PA'],
  ['apps', 'Apps'],
  ['goals', 'Goals'],
  ['assists', 'Assists'],
  ['value', 'Value'],
]
/** Text columns start A→Z, numbers high first. */
const TEXT_KEYS: Key[] = ['name', 'club']

interface Line {
  p: PlayerRow
  row: WorldRow | null
  stats: ClubStats | null
}

/** Players who left the club, where they play now: club, league, season at that club, value. */
export function LeftPlayers({ players }: { players: PlayerRow[] }) {
  const career = useCurrentCareer()
  const config = useConfig()
  // CA and PA only with Settings' "Show hidden" on, as everywhere else
  const hidden = config.showHidden
  const cols = COLS.filter(([k]) => hidden || (k !== 'ca' && k !== 'pa'))
  const { data: world, isPending } = useWorld(career.id)
  const { data: seasons } = useStatsSeasons(career.id)
  const season = seasons?.[0] ?? null
  const { data: stats } = useSeasonStats(career.id, season)
  const lines = useMemo(() => {
    const byId = new Map((world?.file.rows ?? []).map((r) => [r[0], r]))
    return players.map((p): Line => {
      const row = p.fm_uid != null ? (byId.get(p.fm_uid) ?? null) : null
      return { p, row, stats: row ? statsAtClub(stats, row[0], row[23] ?? null) : null }
    })
  }, [players, world, stats])
  // Sort, kept in the address: "-value" = value high first
  const [sortText, setSortText] = useUrlState<string>('lsort', '-value', TEXT)
  const desc = sortText.startsWith('-')
  const key = (
    cols.some(([k]) => k === sortText.replace('-', '')) ? sortText.replace('-', '') : 'value'
  ) as Key
  const sortBy = (k: Key) =>
    setSortText(k === key ? (desc ? k : `-${k}`) : TEXT_KEYS.includes(k) ? k : `-${k}`)
  const sorted = useMemo(() => {
    const val = ({ p, row, stats: s }: Line): string | number | null => {
      switch (key) {
        case 'name':
          return p.name
        case 'club':
          return row ? (row[5] ?? 'Free agent') : null
        case 'league':
          return row
            ? (levelOf(row, world?.file.leagues, world?.file.clubLevels)?.level ?? null)
            : null
        case 'ca':
          return row?.[9] ?? null
        case 'pa':
          return row?.[10] ?? null
        case 'value':
          return row?.[11] ?? null
        default:
          return s ? s[key] : null
      }
    }
    return [...lines].sort((a, b) => {
      const x = val(a)
      const y = val(b)
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1 // blanks last
      const c = typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)
      return desc ? -c : c
    })
  }, [lines, key, desc, world])
  const Arrow = desc ? ChevronDown : ChevronUp
  const th = (k: Key, label: string, right = false) => (
    <th key={k} className={clsx('px-2 py-1 font-medium', right && 'text-right')}>
      <button
        type="button"
        onClick={() => sortBy(k)}
        className={clsx(
          'inline-flex min-h-9 items-center gap-0.5 uppercase select-none hover:text-text',
          key === k && 'text-text',
        )}
      >
        {label}
        {key === k && <Arrow className="size-3.5" aria-hidden />}
      </button>
    </th>
  )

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
    <AnalysisCard title={`Players who left (${players.length})`} info={info} className="mt-3">
      {isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !world ? (
        <p className="text-sm text-muted">Import a save to see where they play now.</p>
      ) : (
        <>
          {/* Phones: one card each, sorted from a menu */}
          <div className="mb-2 flex items-center gap-2 text-sm md:hidden">
            <label htmlFor="left-sort" className="text-muted">
              Sort by
            </label>
            <select
              id="left-sort"
              value={key}
              onChange={(e) => sortBy(e.target.value as Key)}
              className="min-h-10 rounded-md border border-border bg-surface-2 px-2"
            >
              {cols.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => sortBy(key)}
              aria-label={
                desc ? 'High to low: tap for low to high' : 'Low to high: tap for high to low'
              }
              className="inline-flex size-10 items-center justify-center rounded-md border border-border"
            >
              <Arrow className="size-4" aria-hidden />
            </button>
          </div>
          <ul className="grid gap-2 md:hidden">
            {sorted.map(({ p, row, stats: s }) => (
              <li key={p.id} className="grid gap-1.5 rounded-lg bg-surface-2/60 p-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  {name(p)}
                  <span className="shrink-0 font-semibold tabular-nums">{eur(row?.[11])}</span>
                </div>
                <div className="grid gap-1 text-muted">
                  {club(row)}
                  {league(row)}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  {hidden && (
                    <span>
                      CA <span className="text-text tabular-nums">{row?.[9] ?? '–'}</span> · PA{' '}
                      <span className="text-text tabular-nums">{row?.[10] ?? '–'}</span>
                    </span>
                  )}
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
                  {th('name', 'Player')}
                  <th className="px-2 py-1 font-medium uppercase">Position</th>
                  {th('club', 'Club')}
                  {th('league', 'League')}
                  {hidden && th('ca', 'CA', true)}
                  {hidden && th('pa', 'PA', true)}
                  {th('apps', 'Apps', true)}
                  {th('goals', 'Goals', true)}
                  {th('assists', 'Assists', true)}
                  {th('value', 'Value', true)}
                </tr>
              </thead>
              <tbody>
                {sorted.map(({ p, row, stats: s }) => (
                  <tr key={p.id} className="border-t border-border hover:bg-surface-2">
                    <td className="max-w-56 px-2 py-2">{name(p)}</td>
                    <td className="px-2 py-2">
                      <PositionPills text={row?.[7] ?? p.positions} className="flex-nowrap" />
                    </td>
                    <td className="max-w-56 px-2 py-2 text-muted">{club(row)}</td>
                    <td className="max-w-64 px-2 py-2 text-muted">{league(row)}</td>
                    {hidden && (
                      <td className="px-2 py-2 text-right tabular-nums">{row?.[9] ?? '–'}</td>
                    )}
                    {hidden && (
                      <td className="px-2 py-2 text-right tabular-nums">{row?.[10] ?? '–'}</td>
                    )}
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
