import { clsx } from 'clsx'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  analysisGames,
  average,
  gameState,
  groupBy,
  playerImpact,
  ppg,
  record,
  splits,
  STATS,
  xgVsResult,
  type Game,
  type StatDef,
} from '../../competitions/analysis'
import { useAllCompetitions } from '../../competitions/hooks'
import { seasonLabel } from '../../competitions/view'
import { useMatchLog, useTactics } from '../../data/hooks'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { formatDate } from '../../lib/format'
import { TEXT, useUrlState } from '../../lib/urlState'
import { ResultBadge } from '../../pages/competitionParts'
import { Emblem } from '../Emblem'
import { PlayerLink } from '../PlayerLink'
import { FormChart, GoalTimingChart } from './charts'
import {
  AnalysisCard,
  CompPicker,
  GamesButton,
  GroupRows,
  KINDS,
  matchHref,
  type CompOption,
} from './parts'

const selectClass = 'min-h-9 rounded-lg border border-border bg-surface-2 px-2 text-sm'

/**
 * Every game you played, in one place, and what they show together: records by formation,
 * splits, game state, goal timing, xG against results, team stats in wins and losses, form,
 * and players. One set of filters (season, competition, venue) drives all of it.
 */
export function MatchAnalysis() {
  const career = useCurrentCareer()
  const config = useConfig()
  const { data } = useAllCompetitions(career.id)
  const log = useMatchLog(career.id)
  const tactics = useTactics(career.id)
  const [season, setSeason] = useUrlState('aseason', 'all', TEXT)
  // The competitions picked (none: all of them)
  const [picked, setPicked] = useUrlState<string[]>('acomp', [])
  const [venue, setVenue] = useUrlState('avenue', 'all', TEXT)

  const all = useMemo(() => analysisGames(data, config, log.data ?? []), [data, config, log.data])
  const inSeason = all.filter((g) => season === 'all' || String(g.season) === season)
  // Only the competitions played in the chosen season(s)
  const comps: CompOption[] = [
    ...inSeason
      .reduce((m, g) => {
        const id = String(g.compDbId)
        const o = m.get(id) ?? { id, name: g.compName, kind: g.kind, dbId: g.compDbId, games: 0 }
        o.games++
        return m.set(id, o)
      }, new Map<string, CompOption>())
      .values(),
  ].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.name.localeCompare(b.name))
  // Picks from another season that has none of them count as no pick
  const chosen = picked.filter((id) => comps.some((c) => c.id === id))
  const games = inSeason.filter(
    (g) =>
      (!chosen.length || chosen.includes(String(g.compDbId))) &&
      (venue === 'all' || (venue === 'home') === g.home),
  )
  const seasons = [...new Set(all.map((g) => g.season).filter((s): s is number => s != null))].sort(
    (a, b) => b - a,
  )
  const tacticName = (id: string) => tactics.data?.find((t) => t.id === id)?.name ?? 'Tactic'

  if (!data.length) return null
  const r = record(games)
  return (
    <section className="mt-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-bold">Match analysis</h2>
        <select
          aria-label="Season"
          value={season}
          onChange={(e) => setSeason(e.target.value)}
          className={selectClass}
        >
          <option value="all">All seasons</option>
          {seasons.map((s) => (
            <option key={s} value={String(s)}>
              {seasonLabel(s)}
            </option>
          ))}
        </select>
        <CompPicker options={comps} value={chosen} onChange={setPicked} />
        <select
          aria-label="Home or away"
          value={venue}
          onChange={(e) => setVenue(e.target.value)}
          className={selectClass}
        >
          <option value="all">Home and away</option>
          <option value="home">Home</option>
          <option value="away">Away</option>
        </select>
      </div>
      <p className="mb-3 text-sm text-muted tabular-nums">
        {r.played} games · <span className="text-emerald-400">{r.won} W</span> · {r.drawn} D ·{' '}
        <span className="text-red-400">{r.lost} L</span> · goals {r.gf}–{r.ga} ·{' '}
        {ppg(games)?.toFixed(2) ?? '–'} points per game
      </p>
      {!games.length ? (
        <p className="text-sm text-muted">No games with these filters.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <AnalysisCard
            title="Formations"
            info="Your record by the formation each team started with, from the line-ups in the save (an opponent formation you typed in a match's log wins). Tap a row for its games."
          >
            <div className="grid gap-4">
              <div>
                <h4 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                  Against opponent formations
                </h4>
                <GroupRows groups={groupBy(games, (g) => g.theirs)} />
              </div>
              <div>
                <h4 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                  With your formations
                </h4>
                <GroupRows groups={groupBy(games, (g) => g.mine)} />
              </div>
            </div>
          </AnalysisCard>
          <AnalysisCard
            title="Splits"
            info="Home and away, league and cups, and against the top or bottom half of your league's table that season (its current table while the season runs). Tap a row for its games."
          >
            <GroupRows groups={splits(games)} />
          </AnalysisCard>
          <AnalysisCard
            title="Game state"
            info="How games went once the score changed, from the goal minutes in the save. Shows whether you hold leads and react when behind. Tap a row for its games."
          >
            <GroupRows groups={gameState(games)} />
          </AnalysisCard>
          <XgCard games={games} />
          <AnalysisCard
            title="When goals happen"
            info="Goals scored and conceded in 15-minute blocks. Added time counts in the last block of its half."
          >
            <GoalTimingChart games={games} />
          </AnalysisCard>
          <WinsLossesCard games={games} />
          <FormCard games={games} tacticName={tacticName} />
          <PlayersCard games={games} />
          <GamesCard games={games} />
        </div>
      )}
    </section>
  )
}

function XgCard({ games }: { games: Game[] }) {
  const x = xgVsResult(games)
  if (!x.games.length) return null
  const diff = (a: number, b: number) => `${a - b >= 0 ? '+' : ''}${(a - b).toFixed(1)}`
  return (
    <AnalysisCard
      title="xG against the result"
      info="Results set against the chances (xG) both teams made. Wins on fewer chances may not last; losses on more chances point to finishing or luck more than the tactic. Tap a row for its games."
    >
      <div className="mb-3 grid grid-cols-2 gap-2 text-sm tabular-nums">
        <div className="rounded-lg bg-surface-2 p-2">
          <div className="text-xs text-muted">Scored vs xG</div>
          <div>
            <b>{x.goals}</b> from {x.xg.toFixed(1)} xG{' '}
            <span className={x.goals >= x.xg ? 'text-emerald-400' : 'text-red-400'}>
              ({diff(x.goals, x.xg)})
            </span>
          </div>
        </div>
        <div className="rounded-lg bg-surface-2 p-2">
          <div className="text-xs text-muted">Conceded vs xG against</div>
          <div>
            <b>{x.conceded}</b> from {x.xga.toFixed(1)} xG{' '}
            <span className={x.conceded <= x.xga ? 'text-emerald-400' : 'text-red-400'}>
              ({diff(x.conceded, x.xga)})
            </span>
          </div>
        </div>
      </div>
      <GroupRows groups={x.groups} empty="No game went against the chances." />
    </AnalysisCard>
  )
}

const show = (v: number | null, s: StatDef) =>
  v === null ? '–' : s.format === 'pct' ? `${Math.round(v)}%` : v.toFixed(1)

function WinsLossesCard({ games }: { games: Game[] }) {
  const cols: [string, Game[]][] = [
    ['W', games.filter((g) => g.result === 'W')],
    ['D', games.filter((g) => g.result === 'D')],
    ['L', games.filter((g) => g.result === 'L')],
    ['All', games],
  ]
  if (!games.some((g) => g.us)) return null
  return (
    <AnalysisCard
      title="Wins, draws and losses"
      info="Your team's average match stats in wins, draws and losses (and the opponents' chances, below). Where wins and losses differ most is what decides your games."
    >
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-[11px] text-muted">
            <th className="py-1 text-left font-normal" />
            {cols.map(([k, g]) => (
              <th key={k} className="py-1 pl-2 text-right font-normal whitespace-nowrap">
                {k} <span className="text-muted/70">({g.length})</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {STATS.map((s) => (
            <tr key={s.label} className="border-t border-border">
              <td className="py-1.5 pr-2">{s.label}</td>
              {cols.map(([k, g]) => (
                <td
                  key={k}
                  className={clsx(
                    'py-1.5 text-right',
                    k === 'W' && 'text-emerald-300',
                    k === 'L' && 'text-red-300',
                    k === 'All' && 'text-muted',
                  )}
                >
                  {show(average(g, s), s)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </AnalysisCard>
  )
}

function FormCard({ games, tacticName }: { games: Game[]; tacticName: (id: string) => string }) {
  const [metric, setMetric] = useUrlState<'ppg' | 'xg'>('aform', 'ppg', TEXT as never)
  const [window, setWindow] = useState(5)
  return (
    <AnalysisCard
      className="md:col-span-2"
      title="Form"
      info="The average of your last games, game by game: points per game, or xG difference (your xG minus the opponent's). A dashed line marks a change of tactic in your match logs. Tap the chart to open that game."
      right={
        <div className="flex gap-2">
          <select
            aria-label="Measure"
            value={metric}
            onChange={(e) => setMetric(e.target.value as 'ppg' | 'xg')}
            className={selectClass}
          >
            <option value="ppg">Points per game</option>
            <option value="xg">xG difference</option>
          </select>
          <select
            aria-label="Games averaged"
            value={window}
            onChange={(e) => setWindow(Number(e.target.value))}
            className={selectClass}
          >
            {[3, 5, 10].map((n) => (
              <option key={n} value={n}>
                Last {n}
              </option>
            ))}
          </select>
        </div>
      }
    >
      <FormChart games={games} metric={metric} window={window} tacticName={tacticName} />
    </AnalysisCard>
  )
}

function PlayersCard({ games }: { games: Game[] }) {
  const [all, setAll] = useState(false)
  const list = playerImpact(games)
  if (!list.length) return null
  const shown = all ? list : list.slice(0, 15)
  const n = (v: number | null) => v?.toFixed(2) ?? '–'
  return (
    <AnalysisCard
      className="md:col-span-2"
      title="Players"
      info="Your starters: the team's points per game with each player in the starting XI and without him, his average match rating, and his rating in each formation he started in. Tap the starts for his games."
    >
      <div className="-mx-4 overflow-x-auto px-4">
        <table className="w-full min-w-[44rem] text-sm tabular-nums">
          <thead>
            <tr className="text-[11px] text-muted">
              <th className="py-1 text-left font-normal">Player</th>
              <th className="py-1 pl-2 text-right font-normal whitespace-nowrap">Starts</th>
              <th className="py-1 pl-2 text-right font-normal whitespace-nowrap">W D L</th>
              <th
                className="py-1 pl-2 text-right font-normal whitespace-nowrap"
                title="Points per game when he started"
              >
                PPG with
              </th>
              <th
                className="py-1 pl-2 text-right font-normal whitespace-nowrap"
                title="Points per game without him"
              >
                without
              </th>
              <th className="py-1 pl-2 text-right font-normal whitespace-nowrap">Rating</th>
              <th className="py-1 pl-3 text-left font-normal">By formation</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => {
              const r = record(p.starts)
              const better =
                p.ppgWith !== null && p.ppgWithout !== null ? p.ppgWith - p.ppgWithout : null
              return (
                <tr key={p.id ?? p.name} className="border-t border-border">
                  <td className="max-w-48 truncate py-1 pr-2">
                    <PlayerLink uid={p.id}>{p.name}</PlayerLink>
                  </td>
                  <td className="py-1 pl-2 text-right">
                    <GamesButton
                      games={p.starts}
                      title={`${p.name}: starts`}
                      className="px-1.5 py-1 text-right"
                    >
                      {p.starts.length}
                    </GamesButton>
                  </td>
                  <td className="py-1 pl-2 text-right whitespace-nowrap">
                    <span className="text-emerald-400">{r.won}</span> {r.drawn}{' '}
                    <span className="text-red-400">{r.lost}</span>
                  </td>
                  <td
                    className={clsx(
                      'py-1 pl-2 text-right',
                      better !== null && better >= 0.3 && 'text-emerald-400',
                      better !== null && better <= -0.3 && 'text-red-400',
                    )}
                  >
                    {n(p.ppgWith)}
                  </td>
                  <td className="py-1 pl-2 text-right text-muted">{n(p.ppgWithout)}</td>
                  <td className="py-1 pl-2 text-right">{p.rating?.toFixed(2) ?? '–'}</td>
                  <td className="min-w-56 py-1 pl-3 text-xs text-muted">
                    {p.byFormation
                      .slice(0, 3)
                      .map((f) => `${f.formation} ${f.rating.toFixed(2)} (${f.starts})`)
                      .join(' · ')}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {list.length > 15 && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="mt-2 min-h-9 text-sm text-accent hover:underline"
        >
          {all ? 'Show fewer' : `All ${list.length} players`}
        </button>
      )}
    </AnalysisCard>
  )
}

type SortKey = 'date' | 'xg' | 'poss'

function GamesCard({ games }: { games: Game[] }) {
  const [result, setResult] = useUrlState('ares', 'all', TEXT)
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'date', asc: false })
  const [more, setMore] = useState(false)
  const xgd = (g: Game) => (g.us && g.them ? g.us.expected_goals - g.them.expected_goals : null)
  const val = (g: Game): number | string =>
    sort.key === 'date'
      ? g.date
      : sort.key === 'xg'
        ? (xgd(g) ?? -99)
        : (g.us?.possession_percent ?? -1)
  const list = games
    .filter((g) => result === 'all' || g.result === result)
    .sort((a, b) => {
      const [x, y] = [val(a), val(b)]
      const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
      return sort.asc ? c : -c
    })
  const shown = more ? list : list.slice(0, 25)
  const head = (key: SortKey, label: string, className?: string) => (
    <th className={clsx('py-1 font-normal', className)}>
      <button
        type="button"
        onClick={() => setSort((s) => ({ key, asc: s.key === key ? !s.asc : false }))}
        className={clsx('hover:text-text', sort.key === key && 'text-text')}
      >
        {label}
        {sort.key === key ? (sort.asc ? ' ↑' : ' ↓') : ''}
      </button>
    </th>
  )
  return (
    <AnalysisCard
      className="md:col-span-2"
      title="Games"
      info="Every game you played with these filters. Tap a game to open it."
      right={
        <div className="flex gap-1" role="group" aria-label="Result">
          {['all', 'W', 'D', 'L'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setResult(k)}
              aria-pressed={result === k}
              className={clsx(
                'min-h-9 rounded-lg border px-3 text-sm',
                result === k ? 'border-accent bg-accent/15' : 'border-border',
              )}
            >
              {k === 'all' ? 'All' : k}
            </button>
          ))}
        </div>
      }
    >
      <div className="-mx-4 overflow-x-auto px-4">
        <table className="w-full min-w-[34rem] text-sm tabular-nums sm:min-w-[44rem]">
          <thead>
            <tr className="text-left text-[11px] text-muted">
              {head('date', 'Date')}
              <th className="hidden py-1 font-normal sm:table-cell">Competition</th>
              <th className="py-1 font-normal" />
              <th className="py-1 font-normal">Opponent</th>
              <th className="py-1 text-center font-normal">Score</th>
              <th className="py-1 font-normal">Formations</th>
              {head('xg', 'xG', 'text-right')}
              {head('poss', 'Poss.', 'text-right')}
            </tr>
          </thead>
          <tbody>
            {shown.map((g) => (
              <tr key={g.key} className="border-t border-border hover:bg-surface-2">
                <td className="py-1.5 pr-2 whitespace-nowrap text-muted">
                  <Link to={matchHref(g)} className="hover:text-accent">
                    {formatDate(g.date)}
                  </Link>
                </td>
                <td className="hidden max-w-44 py-1.5 pr-2 sm:table-cell">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Emblem
                      kind="comp"
                      id={g.compDbId}
                      className="size-4 shrink-0 object-contain"
                    />
                    <span className="truncate">{g.compName}</span>
                  </span>
                </td>
                <td className="py-1.5 pr-2 text-xs text-muted">{g.home ? 'H' : 'A'}</td>
                <td className="max-w-52 py-1.5 pr-2">
                  <Link
                    to={matchHref(g)}
                    className="flex min-w-0 items-center gap-1.5 hover:text-accent"
                  >
                    <Emblem
                      kind="club"
                      id={g.opponent.crest}
                      className="size-4 shrink-0 object-contain"
                    />
                    <span className="truncate">{g.opponent.name}</span>
                  </Link>
                </td>
                <td className="py-1.5 pr-2">
                  <Link
                    to={matchHref(g)}
                    className="flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <b>
                      {g.gf}–{g.ga}
                    </b>
                    <ResultBadge r={g.result} />
                  </Link>
                </td>
                <td className="py-1.5 pr-2 text-xs whitespace-nowrap text-muted">
                  {g.mine ?? '?'} v {g.theirs ?? '?'}
                </td>
                <td className="py-1.5 pr-2 text-right whitespace-nowrap">
                  {g.us && g.them
                    ? `${g.us.expected_goals.toFixed(2)}–${g.them.expected_goals.toFixed(2)}`
                    : '–'}
                </td>
                <td className="py-1.5 text-right">{g.us ? `${g.us.possession_percent}%` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.length > 25 && (
        <button
          type="button"
          onClick={() => setMore(!more)}
          className="mt-2 min-h-9 text-sm text-accent hover:underline"
        >
          {more ? 'Show fewer' : `All ${list.length} games`}
        </button>
      )}
    </AnalysisCard>
  )
}
