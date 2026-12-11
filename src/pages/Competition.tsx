import { clsx } from 'clsx'
import { ArrowLeft } from 'lucide-react'
import { NUM, useUrlState, oneOf } from '../lib/urlState'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Card, Placeholder } from '../components/ui'
import { useCompetitions } from '../competitions/hooks'
import {
  clubsOf,
  lastPlayedMatchday,
  leagueTable,
  matchCountLabel,
  matchdayCount,
  matchdayOf,
  positionsByMatchday,
  type Venue,
} from '../competitions/league'
import type { CompetitionsFile, SaveCompetition } from '../competitions/types'
import {
  compInfo,
  compLabel,
  crestIds,
  cupRounds,
  isInternational,
  leaders,
  myFixtures,
  seasonLabel,
  type Leader,
} from '../competitions/view'
import { useSeasonStats, useStatsSeasons, useWorld } from '../world/hooks'
import { seasonText } from '../data/seasons'
import { topLeagueStats } from '../world/benchmarks'
import { hasLeagueLines } from '../world/stats'
import { useMemo } from 'react'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { SERIES_COLORS } from '../lib/seriesColors'
import { PlayerLink } from '../components/PlayerLink'
import { FixtureRow, ResultBadge, Tabs } from './competitionParts'
import { CupRounds } from './cupParts'
import { ordinal } from '../competitions/season'
import { Emblem } from '../components/Emblem'
import { Face } from '../components/Pictures'
import { ratingColor } from '../competitions/matchView'

export function Competition() {
  const { dbId = '' } = useParams()
  const [params] = useSearchParams()
  const career = useCurrentCareer()
  const config = useConfig()
  const season = params.get('season') ? Number(params.get('season')) : null
  const { data, isPending, error } = useCompetitions(career.id, season)
  const comp = data?.competitions.find((c) => String(c.databaseId) === dbId)

  if (isPending) return <p className="text-sm text-muted">Loading…</p>
  if (error) return <Placeholder>{error.message}</Placeholder>
  if (!data || !comp) return <Placeholder>Competition not found in this season.</Placeholder>
  const kind = compInfo(config, comp)?.kind ?? 'cup'
  const myRow =
    kind === 'league' ? leagueTable(comp.fixtures).find((r) => r.club === data.club) : undefined

  return (
    <>
      <Link
        to={`/competitions?season=${data.season ?? ''}`}
        className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden /> Competitions
      </Link>
      <section className="relative mb-4 overflow-hidden card p-4 sm:p-5">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgb(34_197_94/0.14),transparent_60%)]"
          aria-hidden
        />
        <div className="relative flex items-center gap-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/[0.05] sm:size-20">
            <Emblem
              kind="comp"
              id={comp.databaseId}
              className="size-12 object-contain sm:size-14"
            />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              {data.season ? `Season ${seasonLabel(data.season)}` : kind}
            </p>
            <h1 className="truncate text-2xl font-extrabold tracking-tight sm:text-3xl">
              {compLabel(config, comp)}
            </h1>
            <p className="text-sm text-muted capitalize">{kind}</p>
          </div>
          {myRow && (
            <span className="text-right">
              <span className="block text-4xl leading-none font-black text-accent tabular-nums">
                {ordinal(myRow.position)}
              </span>
              <span className="text-xs text-muted tabular-nums">{myRow.points} pts</span>
            </span>
          )}
        </div>
      </section>
      {kind === 'league' ? (
        <League file={data} comp={comp} />
      ) : kind === 'cup' ? (
        <Cup file={data} comp={comp} />
      ) : (
        <Friendlies file={data} comp={comp} />
      )}
    </>
  )
}

type LeagueTab = 'table' | 'matchdays' | 'positions' | 'fixtures' | 'players'

function League({ file, comp }: { file: CompetitionsFile; comp: SaveCompetition }) {
  const [tab, setTab] = useUrlState<LeagueTab>(
    'tab',
    'table',
    oneOf({ table: true, matchdays: true, positions: true, fixtures: true, players: true }),
  )
  return (
    <>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          ['table', 'Table'],
          ['matchdays', 'Matchdays'],
          ['positions', 'Positions'],
          ['fixtures', 'My games'],
          ['players', 'Players'],
        ]}
      />
      {tab === 'table' && <LeagueTable file={file} comp={comp} />}
      {tab === 'matchdays' && <Matchdays file={file} comp={comp} />}
      {tab === 'positions' && <PositionChart file={file} comp={comp} />}
      {tab === 'fixtures' && <MyGames file={file} comp={comp} />}
      {tab === 'players' && <LeaguePlayers file={file} comp={comp} />}
    </>
  )
}

function LeagueTable({ file, comp }: { file: CompetitionsFile; comp: SaveCompetition }) {
  const last = lastPlayedMatchday(comp.fixtures)
  const [venue, setVenue] = useUrlState<Venue>(
    'venue',
    'all',
    oneOf({ all: true, home: true, away: true }),
  )
  const [md, setMd] = useUrlState<number>('table-md', last, NUM)
  const rows = leagueTable(comp.fixtures, { matchday: md || null, venue })
  const crests = crestIds(file)
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="min-w-60 flex-1">
          <Tabs
            value={venue}
            onChange={setVenue}
            options={[
              ['all', 'Overall'],
              ['home', 'Home'],
              ['away', 'Away'],
            ]}
          />
        </div>
        <label className="mb-3 flex min-h-11 min-w-60 flex-1 items-center gap-3 rounded-lg border border-border bg-surface px-3 text-sm">
          <span className="shrink-0 text-muted">After matchday</span>
          <input
            type="range"
            aria-label="Table after matchday"
            min={1}
            max={Math.max(last, 1)}
            step={1}
            value={Math.min(md || last, Math.max(last, 1))}
            onChange={(e) => setMd(Number(e.target.value))}
            className="h-2 min-w-0 flex-1 cursor-pointer accent-[var(--color-accent)]"
          />
          <span className="w-6 shrink-0 text-right font-semibold tabular-nums">
            {Math.min(md || last, Math.max(last, 1))}
          </span>
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm tabular-nums">
          <thead className="bg-surface-2 text-xs text-muted">
            <tr>
              <th className="px-2 py-2 text-right">#</th>
              <th className="px-2 py-2 text-left">Club</th>
              <th className="px-2 py-2">P</th>
              <th className="px-2 py-2">W</th>
              <th className="px-2 py-2">D</th>
              <th className="px-2 py-2">L</th>
              <th className="hidden px-2 py-2 sm:table-cell">GF</th>
              <th className="hidden px-2 py-2 sm:table-cell">GA</th>
              <th className="px-2 py-2">GD</th>
              <th className="px-2 py-2">Pts</th>
              <th className="hidden px-2 py-2 text-left md:table-cell">Form</th>
            </tr>
          </thead>
          <tbody className="bg-surface">
            {rows.map((r) => (
              <tr
                key={r.club}
                className={clsx(
                  'border-t border-border text-center',
                  r.club === file.club && 'bg-accent/10 font-semibold',
                )}
              >
                <td className="px-2 py-2 text-right text-muted">{r.position}</td>
                <td className="px-2 py-2 text-left">
                  <span className="flex min-w-0 items-center gap-2">
                    <Emblem kind="club" id={crests.get(r.club)} fallback />
                    <span className="max-w-40 truncate">{r.short}</span>
                  </span>
                </td>
                <td className="px-2 py-2">{r.played}</td>
                <td className="px-2 py-2">{r.won}</td>
                <td className="px-2 py-2">{r.drawn}</td>
                <td className="px-2 py-2">{r.lost}</td>
                <td className="hidden px-2 py-2 sm:table-cell">{r.gf}</td>
                <td className="hidden px-2 py-2 sm:table-cell">{r.ga}</td>
                <td className="px-2 py-2">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                <td className="px-2 py-2 font-bold">{r.points}</td>
                <td className="hidden px-2 py-2 md:table-cell">
                  <span className="flex gap-0.5">
                    {r.form.map((o, i) => (
                      <ResultBadge key={i} r={o} />
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">{matchCountLabel(comp.fixtures)}</p>
    </>
  )
}

function Matchdays({ file, comp }: { file: CompetitionsFile; comp: SaveCompetition }) {
  const total = matchdayCount(comp.fixtures)
  const [md, setMd] = useUrlState('md', Math.max(1, lastPlayedMatchday(comp.fixtures)), NUM)
  const games = comp.fixtures.filter((f) => matchdayOf(f) === md)
  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setMd(Math.max(1, md - 1))}
          className="min-h-11 rounded-lg border border-border px-3"
          aria-label="Previous matchday"
        >
          ‹
        </button>
        <select
          aria-label="Matchday"
          value={md}
          onChange={(e) => setMd(Number(e.target.value))}
          className="min-h-11 flex-1 rounded-lg border border-border bg-surface px-3 text-base md:text-sm"
        >
          {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              Matchday {n}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setMd(Math.min(total, md + 1))}
          className="min-h-11 rounded-lg border border-border px-3"
          aria-label="Next matchday"
        >
          ›
        </button>
      </div>
      <Card className="grid grid-cols-[minmax(0,1fr)] gap-0.5 p-2">
        {games.map((f, i) => (
          <FixtureRow key={i} f={f} club={file.club} compDbId={comp.databaseId} label={`MD${md}`} />
        ))}
      </Card>
    </>
  )
}

function PositionChart({ file, comp }: { file: CompetitionsFile; comp: SaveCompetition }) {
  const positions = positionsByMatchday(comp.fixtures)
  const clubs = clubsOf(comp.fixtures)
  const [others, setOthers] = useUrlState<number[]>('compare', [])
  const teams = clubs.size
  const shown = [file.club, ...others].filter((c) => positions.has(c))
  const n = Math.max(...[...positions.values()].map((p) => p.length), 0)
  if (n === 0) return <Placeholder>No matchday played yet.</Placeholder>
  const W = 640
  const H = 320
  const pad = { l: 28, r: 12, t: 12, b: 24 }
  const x = (i: number) =>
    pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i / (n - 1)) * (W - pad.l - pad.r))
  const y = (pos: number) => pad.t + ((pos - 1) / Math.max(teams - 1, 1)) * (H - pad.t - pad.b)
  const colorOf = (i: number) =>
    i === 0 ? 'var(--color-accent)' : SERIES_COLORS[i % SERIES_COLORS.length]
  return (
    <Card>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="League position after each matchday"
      >
        {[1, Math.ceil(teams / 2), teams].map((p) => (
          <g key={p}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(p)}
              y2={y(p)}
              stroke="var(--color-border)"
              strokeDasharray="3 4"
            />
            <text
              x={pad.l - 6}
              y={y(p) + 4}
              textAnchor="end"
              fontSize="11"
              fill="var(--color-muted)"
            >
              {p}
            </text>
          </g>
        ))}
        {Array.from({ length: n }, (_, i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 6}
            textAnchor="middle"
            fontSize="11"
            fill="var(--color-muted)"
          >
            {i + 1}
          </text>
        ))}
        {shown.map((club, si) => {
          const pts = positions.get(club)!
          return (
            <g key={club}>
              <polyline
                points={pts.map((p, i) => `${x(i)},${y(p)}`).join(' ')}
                fill="none"
                stroke={colorOf(si)}
                strokeWidth={si === 0 ? 3 : 2}
              />
              {pts.map((p, i) => (
                <circle key={i} cx={x(i)} cy={y(p)} r={si === 0 ? 4 : 3} fill={colorOf(si)}>
                  <title>{`${clubs.get(club)?.short}: ${p} after matchday ${i + 1}`}</title>
                </circle>
              ))}
            </g>
          )
        })}
      </svg>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {shown.map((club, si) => (
          <span
            key={club}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-1"
          >
            <span className="size-2.5 rounded-full" style={{ backgroundColor: colorOf(si) }} />
            {clubs.get(club)?.short}
            {si > 0 && (
              <button
                type="button"
                aria-label={`Remove ${clubs.get(club)?.short}`}
                onClick={() => setOthers(others.filter((o) => o !== club))}
                className="text-muted hover:text-text"
              >
                ×
              </button>
            )}
          </span>
        ))}
        {others.length < 4 && (
          <select
            value=""
            aria-label="Add a club"
            onChange={(e) => e.target.value && setOthers([...others, Number(e.target.value)])}
            className="min-h-9 rounded-lg border border-border bg-surface px-2 text-base md:text-sm"
          >
            <option value="">Add a club…</option>
            {[...clubs.entries()]
              .filter(([c]) => !shown.includes(c))
              .sort((a, b) => a[1].short.localeCompare(b[1].short))
              .map(([c, v]) => (
                <option key={c} value={c}>
                  {v.short}
                </option>
              ))}
          </select>
        )}
      </div>
    </Card>
  )
}

function MyGames({ file, comp }: { file: CompetitionsFile; comp: SaveCompetition }) {
  const config = useConfig()
  const games = myFixtures(file, comp)
  const kind = compInfo(config, comp)?.kind
  const rounds =
    kind === 'cup' ? cupRounds(comp, config.learned.rounds ?? {}, config.learned.phases ?? {}) : []
  const labelOf = (f: (typeof games)[number]) =>
    kind === 'league'
      ? `MD${matchdayOf(f)}`
      : kind === 'cup'
        ? (rounds.find((r) => r.stages.includes(f.stage))?.name ?? null)
        : null
  return (
    <Card className="grid grid-cols-[minmax(0,1fr)] gap-0.5 p-2">
      {games.length === 0 && <p className="p-2 text-sm text-muted">No games.</p>}
      {games.map((f, i) => (
        <FixtureRow
          key={i}
          f={f}
          club={file.club}
          compDbId={comp.databaseId}
          label={labelOf(f)}
          flags={isInternational(comp.fixtures)}
        />
      ))}
    </Card>
  )
}

/**
 * A league's players: the season stats FM keeps for every player, his league games in this
 * league that season (wherever he plays now). FM's per-match records only cover some teams, so they are used
 * only when the season stats are not there (an older import).
 */
function LeaguePlayers({ file, comp }: { file: CompetitionsFile; comp: SaveCompetition }) {
  const career = useCurrentCareer()
  const { data: world } = useWorld(career.id)
  const { data: seasons } = useStatsSeasons(career.id)
  // Only this season's own stats, and only with league lines (reader 47 on): they say which
  // league each player's games were in, wherever he plays now
  const season = file.season != null && seasons?.includes(file.season) ? file.season : null
  const { data: statsFile, isPending } = useSeasonStats(career.id, season)
  // A file whose league lines are all missing (FM 27.2 saves read by fmsave 0.18.1) is not
  // usable: the per-match records are shown instead
  const usable = hasLeagueLines(statsFile)
  const all = useMemo(() => {
    if (!world || !statsFile || !hasLeagueLines(statsFile) || comp.databaseId == null) return null
    const stats = topLeagueStats(statsFile, [comp.databaseId])
    const out: Leader[] = []
    for (const r of world.file.rows) {
      const st = stats.get(r[0])
      if (!st) continue
      const apps = (st.starts ?? 0) + (st.substitute_appearances ?? 0)
      if (!apps) continue
      // His club in this league that season (reader 50), else his club now
      const then = statsFile.clubs?.[`${r[0]}:${comp.databaseId}`]
      out.push({
        key: String(r[0]),
        name: r[1],
        club: then ? then[1] : (r[5] ?? ''),
        clubId: then ? then[0] : (r[23] ?? null),
        apps,
        goals: st.goals ?? 0,
        assists: st.assists ?? 0,
        rating: st.rated_appearances ? (st.average_rating ?? null) : null,
      })
    }
    return out
  }, [world, statsFile, comp.databaseId])
  if (comp.databaseId != null && (isPending || !world) && season !== null)
    return <Placeholder>Loading the season stats…</Placeholder>
  if (!all)
    return (
      <>
        {comp.databaseId != null && file.season != null && !usable && (
          <p className="mb-2 text-xs text-muted">
            {seasonText(file.season)} player stats with leagues are not stored, so this list only
            has the matches FM recorded player by player. Importing a save from the end of that
            season adds them.
          </p>
        )}
        <Players file={file} comp={comp} />
      </>
    )
  return <Players file={file} comp={comp} list={all} />
}

type LeaderSort = 'goals' | 'assists' | 'rating'

function Players({
  file,
  comp,
  list,
}: {
  file: CompetitionsFile
  comp: SaveCompetition
  /** The players to rank (default: FM's per-match records for the competition). */
  list?: Leader[]
}) {
  const [sort, setSort] = useUrlState<LeaderSort>(
    'sort',
    'goals',
    oneOf({ goals: true, assists: true, rating: true }),
  )
  const all = list ?? leaders(file, comp.id)
  const rows = [...all]
    .filter((l) => (sort === 'rating' ? l.rating !== null : l[sort] > 0))
    .sort((a, b) =>
      sort === 'rating'
        ? (b.rating ?? 0) - (a.rating ?? 0) || b.apps - a.apps
        : b[sort] - a[sort] || a.apps - b.apps,
    )
    .slice(0, 20)
  const mine = crestIds(file).get(file.club)
  return (
    <>
      <Tabs
        value={sort}
        onChange={setSort}
        options={[
          ['goals', 'Goals'],
          ['assists', 'Assists'],
          ['rating', 'Average rating'],
        ]}
      />
      {rows.length === 0 ? (
        <Placeholder>No player stats yet.</Placeholder>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm tabular-nums">
            <thead className="bg-surface-2 text-xs text-muted">
              <tr>
                <th className="px-2 py-2 text-right">#</th>
                <th className="px-2 py-2 text-left">Player</th>
                <th className="px-2 py-2 text-left">Club</th>
                <th className="px-2 py-2">Apps</th>
                <th className="px-2 py-2">Gls</th>
                <th className="px-2 py-2">Ast</th>
                <th className="px-2 py-2">Rating</th>
              </tr>
            </thead>
            <tbody className="bg-surface">
              {rows.map((l, i) => (
                <tr
                  key={l.key}
                  className={clsx(
                    'border-t border-border text-center',
                    l.clubId != null && l.clubId === mine && 'bg-accent/5',
                  )}
                >
                  <td className="px-2 py-2 text-right">
                    <span
                      className={clsx(
                        'inline-grid size-6 place-items-center rounded-full text-xs font-bold',
                        i === 0
                          ? 'bg-amber-400/20 text-amber-300'
                          : i === 1
                            ? 'bg-slate-300/15 text-slate-200'
                            : i === 2
                              ? 'bg-orange-400/15 text-orange-300'
                              : 'text-muted',
                      )}
                    >
                      {i + 1}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-left">
                    <span className="flex min-w-0 items-center gap-2">
                      <Face id={Number(l.key) || null} className="size-8 shrink-0 rounded-full" />
                      <span className="max-w-44 truncate">
                        <PlayerLink uid={l.key}>{l.name}</PlayerLink>
                      </span>
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-left text-muted">
                    <span className="flex min-w-0 items-center gap-2">
                      <Emblem kind="club" id={l.clubId} fallback />
                      <span className="max-w-32 truncate">{l.club}</span>
                    </span>
                  </td>
                  <td className="px-2 py-2">{l.apps}</td>
                  <td className={clsx('px-2 py-2', sort === 'goals' && 'font-bold')}>{l.goals}</td>
                  <td className={clsx('px-2 py-2', sort === 'assists' && 'font-bold')}>
                    {l.assists}
                  </td>
                  <td
                    className={clsx(
                      'px-2 py-2',
                      ratingColor(l.rating),
                      sort === 'rating' && 'font-bold',
                    )}
                  >
                    {l.rating?.toFixed(2) ?? '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function Cup({ file, comp }: { file: CompetitionsFile; comp: SaveCompetition }) {
  const config = useConfig()
  const [tab, setTab] = useUrlState<'rounds' | 'fixtures' | 'players'>(
    'tab',
    'rounds',
    oneOf({ rounds: true, fixtures: true, players: true }),
  )
  const rounds = cupRounds(comp, config.learned.rounds ?? {}, config.learned.phases ?? {})
  return (
    <>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          ['rounds', 'Rounds'],
          ['fixtures', 'My games'],
          ['players', 'Players'],
        ]}
      />
      {tab === 'rounds' && <CupRounds file={file} comp={comp} rounds={rounds} />}
      {tab === 'fixtures' && <MyGames file={file} comp={comp} />}
      {tab === 'players' && <Players file={file} comp={comp} />}
    </>
  )
}

function Friendlies({ file, comp }: { file: CompetitionsFile; comp: SaveCompetition }) {
  return <MyGames file={file} comp={comp} />
}
