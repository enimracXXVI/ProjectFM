import { clsx } from 'clsx'
import { useMemo, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Emblem } from '../components/Emblem'
import { InfoTip } from '../components/ChartFrame'
import { leaguePhaseTable, matchdayCount, matchdayOf } from '../competitions/league'
import type { CompetitionsFile, Fixture, SaveCompetition } from '../competitions/types'
import {
  bracket,
  extraTime,
  fixtureKey,
  goalsOf,
  isInternational,
  leagueZones,
  tieWinner,
  type BracketColumn,
  type CupRound,
  type Tie,
  type TieSide,
} from '../competitions/view'
import { NUM, TEXT, useUrlState, oneOf } from '../lib/urlState'
import { FixtureRow, ResultBadge, SMALL_FLAG, Tabs } from './competitionParts'

const fmtDate = (d: string | null) =>
  d
    ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    : ''

const matchUrl = (compDbId: number | null, f: Fixture) =>
  `/competitions/${compDbId}/match/${fixtureKey(f)}?season=${f.season ?? ''}`

/** Rounds that share a name (both paths of a qualifying round) shown together. */
interface RoundGroup {
  key: string
  name: string
  date: string | null
  parts: { label: string | null; round: CupRound }[]
}

function groupRounds(rounds: CupRound[]): RoundGroup[] {
  const out: RoundGroup[] = []
  for (const r of rounds) {
    const [base, path] = r.phase !== null && !r.league ? r.name.split(' · ') : [r.name]
    const g = out.find((x) => x.name === base && !r.league && !x.parts[0].round.league)
    if (g && path) g.parts.push({ label: path, round: r })
    else
      out.push({ key: r.key, name: base, date: r.date, parts: [{ label: path ?? null, round: r }] })
  }
  return out
}

const gamesOf = (r: CupRound) => [...(r.league ?? []), ...r.ties.flatMap((t) => t.legs)]

/** A cup's rounds: a menu of rounds, then the chosen one; or the knockout bracket. */
export function CupRounds({
  file,
  comp,
  rounds,
}: {
  file: CompetitionsFile
  comp: SaveCompetition
  rounds: CupRound[]
}) {
  const groups = useMemo(() => groupRounds(rounds), [rounds])
  const flags = useMemo(() => isInternational(comp.fixtures), [comp.fixtures])
  const columns = useMemo(() => bracket(rounds), [rounds])
  const [view, setView] = useUrlState<'rounds' | 'bracket'>(
    'view',
    'rounds',
    oneOf({ rounds: true, bracket: true }),
  )
  const mineIn = (g: RoundGroup) =>
    g.parts.some(({ round }) =>
      gamesOf(round).some((f) => f.home === file.club || f.away === file.club),
    )
  const played = (g: RoundGroup) =>
    g.parts.some(({ round }) => gamesOf(round).some((f) => f.played))
  // Open on the round the club last played in, else the latest with results
  const fallback =
    groups.filter((g) => mineIn(g) && played(g)).at(-1)?.key ??
    groups.filter(played).at(-1)?.key ??
    groups[0]?.key ??
    ''
  const [picked, setPicked] = useUrlState('round', fallback, TEXT)
  const current = groups.find((g) => g.key === picked) ?? groups.find((g) => g.key === fallback)
  if (!current) return <p className="text-sm text-muted">No rounds yet.</p>
  return (
    <div className="grid gap-4">
      {columns && (
        <Tabs
          value={view}
          onChange={setView}
          options={[
            ['rounds', 'Rounds'],
            ['bracket', 'Bracket'],
          ]}
        />
      )}
      {columns && view === 'bracket' ? (
        <Bracket columns={columns} club={file.club} compDbId={comp.databaseId} flags={flags} />
      ) : (
        <>
          <nav
            aria-label="Rounds"
            className="-mx-1 flex [scrollbar-width:none] gap-1.5 overflow-x-auto px-1 pb-1 [&::-webkit-scrollbar]:hidden"
          >
            {groups.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setPicked(g.key)}
                aria-current={g === current ? 'true' : undefined}
                className={clsx(
                  'grid min-h-11 shrink-0 rounded-xl border px-3 py-1.5 text-left leading-tight',
                  g === current
                    ? 'border-accent bg-accent/15 text-text'
                    : 'border-border bg-surface text-muted hover:text-text',
                )}
              >
                <span className="flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap">
                  {g.name}
                  {mineIn(g) && (
                    <span className="size-1.5 rounded-full bg-accent" aria-label="your club" />
                  )}
                </span>
                <span className="text-[11px] text-muted">{fmtDate(g.date)}</span>
              </button>
            ))}
          </nav>
          {current.parts.map(({ label, round }) =>
            round.league ? (
              <LeaguePhase
                key={round.key}
                file={file}
                comp={comp}
                fixtures={round.league}
                flags={flags}
                zones={leagueZones(rounds, round, comp.databaseId)}
              />
            ) : (
              <section key={round.key} className="grid gap-2">
                {label && (
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    {label}
                    <span className="rounded-full bg-surface-2 px-2 text-xs font-normal text-muted">
                      {round.ties.length}
                    </span>
                  </h3>
                )}
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                  {[...round.ties]
                    .sort(
                      (a, b) =>
                        Number([b.a.club, b.b.club].includes(file.club)) -
                        Number([a.a.club, a.b.club].includes(file.club)),
                    )
                    .map((t) => (
                      <TieCard
                        key={t.key}
                        tie={t}
                        club={file.club}
                        compDbId={comp.databaseId}
                        flags={flags}
                      />
                    ))}
                </div>
              </section>
            ),
          )}
        </>
      )}
    </div>
  )
}

/**
 * One tie, scoreboard style: a line per club, a column per leg, then the aggregate and the
 * shoot-out. The card opens the latest game; each leg's score opens that game.
 */
function TieCard({
  tie,
  club,
  compDbId,
  flags,
  pens = true,
}: {
  tie: Tie
  club: number
  compDbId: number | null
  flags: boolean
  /** Keep a penalties column (so cards line up with ones that have a shoot-out). */
  pens?: boolean
}) {
  const navigate = useNavigate()
  const legs = [...tie.legs].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  const two = legs.length > 1
  const winner = tieWinner(tie)
  const mine = tie.a.club === club || tie.b.club === club
  const shootout = legs.find((l) => l.pens)
  const penCol = pens || !!shootout
  // Decided in extra time: not when it went on to penalties
  const aet = !shootout && legs.some(extraTime)
  const latest = legs.filter((l) => l.played).at(-1)
  const cols =
    'grid items-center gap-1 ' +
    // The penalties column is always there, so every card's scores line up
    (two
      ? penCol
        ? 'grid-cols-[minmax(0,1fr)_1.5rem_1.5rem_2rem_1.75rem]'
        : 'grid-cols-[minmax(0,1fr)_1.5rem_1.5rem_2rem]'
      : penCol
        ? 'grid-cols-[minmax(0,1fr)_2rem_1.75rem]'
        : 'grid-cols-[minmax(0,1fr)_2rem]')
  const pensOf = (s: TieSide) =>
    shootout?.pens ? (shootout.home === s.club ? shootout.pens[0] : shootout.pens[1]) : null
  const side = (s: TieSide, i: 0 | 1) => {
    const won = winner !== null && winner === s.club
    const lost = winner !== null && winner !== s.club
    return (
      <div className={clsx(cols, '-mx-1 rounded-md px-1', won && 'bg-emerald-500/15')}>
        <ClubName side={s} flags={flags} won={won} lost={lost} mine={s.club === club} />
        {two &&
          legs.map((l, k) => (
            <Score key={k} f={l} compDbId={compDbId}>
              {goalsOf(l, s.club) ?? ''}
            </Score>
          ))}
        <Score f={two ? null : legs[0]} compDbId={compDbId} strong>
          {tie.agg ? tie.agg[i] : ''}
        </Score>
        {penCol && (
          <span
            className={clsx('text-center text-xs tabular-nums', won ? 'text-text' : 'text-muted')}
          >
            {shootout ? `(${pensOf(s)})` : ''}
          </span>
        )}
      </div>
    )
  }
  return (
    <article
      onClick={() => latest && navigate(matchUrl(compDbId, latest))}
      className={clsx(
        'grid gap-1 rounded-lg border bg-surface px-2.5 py-2 text-sm',
        latest && 'cursor-pointer hover:border-muted',
        mine ? 'border-accent/60' : 'border-border',
      )}
    >
      <div className={clsx(cols, 'text-[10px] tracking-wide text-muted uppercase')}>
        <span className="truncate">
          {legs.map((l) => fmtDate(l.date)).join(' · ')}
          {aet && (
            <span className="ml-1.5 rounded bg-accent/20 px-1.5 py-px font-semibold text-accent normal-case">
              a.e.t.
            </span>
          )}
        </span>
        {two &&
          legs.map((_, k) => (
            <span key={k} className="text-center">
              {k ? '2nd' : '1st'}
            </span>
          ))}
        <span className="text-center">{two ? 'Agg' : ''}</span>
        {penCol && <span className="text-center">{shootout ? 'Pen' : ''}</span>}
      </div>
      {side(tie.a, 0)}
      {side(tie.b, 1)}
    </article>
  )
}

function ClubName({
  side,
  flags,
  won,
  lost,
  mine,
}: {
  side: TieSide | null | undefined
  flags: boolean
  won?: boolean
  lost?: boolean
  mine?: boolean
}) {
  return (
    <span
      className={clsx(
        'flex h-6 min-w-0 items-center gap-1.5',
        won && 'font-semibold',
        lost && 'text-muted',
        mine && 'text-accent',
      )}
    >
      <Emblem kind="club" id={side?.crest} fallback />
      <span className="truncate" title={side?.name}>
        {side?.name ?? <span className="text-muted">To be decided</span>}
      </span>
      {flags && <Emblem kind="flag" id={side?.nation} className={SMALL_FLAG} fallback />}
    </span>
  )
}

/** A score cell; a played game opens its match page (without opening the card's game). */
function Score({
  f,
  compDbId,
  strong,
  children,
}: {
  f: Fixture | null
  compDbId: number | null
  strong?: boolean
  children: ReactNode
}) {
  const cls = clsx(
    'grid h-6 place-items-center rounded tabular-nums',
    strong ? 'bg-surface-2 font-bold' : 'text-muted',
  )
  if (f?.played)
    return (
      <Link
        to={matchUrl(compDbId, f)}
        onClick={(e) => e.stopPropagation()}
        className={clsx(cls, 'hover:ring-1 hover:ring-accent')}
      >
        {children}
      </Link>
    )
  return <span className={cls}>{children}</span>
}

/**
 * The knockout rounds as a bracket: each column has twice the places of the next, every tie
 * centred on its place and joined by lines to the tie it leads to. Empty places are clubs that
 * came in later.
 */
function Bracket({
  columns,
  club,
  compDbId,
  flags,
}: {
  columns: BracketColumn[]
  club: number
  compDbId: number | null
  flags: boolean
}) {
  // Tall enough that no two cards in a column overlap
  const CARD = 92
  const height = Math.max(
    ...columns.map((col) => {
      const real = col.slots.map((s, i) => (s.empty ? -1 : i)).filter((i) => i >= 0)
      let gap = col.slots.length
      for (let k = 1; k < real.length; k++) gap = Math.min(gap, real[k] - real[k - 1])
      return (CARD * col.slots.length) / Math.max(gap, 1)
    }),
  )
  const y = (i: number, n: number) => ((i + 0.5) / n) * 1000
  // Room above the first card and below the last, so no card covers a round's name
  const pad = CARD / 2
  // A penalties column only when some tie went to penalties
  const pens = columns.some((c) => c.slots.some((s) => s.tie?.legs.some((l) => l.pens)))
  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex min-w-max">
        {columns.map((col, k) => (
          <div key={col.name + k} className="flex min-w-72 flex-1">
            {k > 0 && (
              // Lines from the two places of the column before to this one
              <svg
                viewBox="0 0 24 1000"
                preserveAspectRatio="none"
                className="w-6 shrink-0 text-border"
                // Below the round's name (h-5 + mb-2), then the same room as the cards
                style={{ height, marginTop: 28 + pad, marginBottom: pad }}
                aria-hidden
              >
                {col.slots.map((s, j) => {
                  const prev = columns[k - 1].slots
                  const kids = [2 * j, 2 * j + 1].filter((i) => prev[i] && !prev[i].empty)
                  if (!kids.length || s.empty) return null
                  const yc = y(j, col.slots.length)
                  const ys = kids.map((i) => y(i, prev.length))
                  return (
                    <g
                      key={j}
                      stroke="currentColor"
                      strokeWidth="1.5"
                      fill="none"
                      vectorEffect="non-scaling-stroke"
                    >
                      {ys.map((yy, m) => (
                        <path key={m} d={`M0 ${yy} H12 V${yc}`} vectorEffect="non-scaling-stroke" />
                      ))}
                      <path d={`M12 ${yc} H24`} vectorEffect="non-scaling-stroke" />
                    </g>
                  )
                })}
              </svg>
            )}
            <section className="min-w-0 flex-1">
              <h3 className="mb-2 h-5 truncate text-center text-xs font-semibold tracking-wide text-muted uppercase">
                {col.name}
              </h3>
              <div className="relative" style={{ height, marginBlock: pad }}>
                {col.slots.map((s, i) =>
                  s.empty ? null : (
                    <div
                      key={i}
                      className="absolute inset-x-0 -translate-y-1/2"
                      style={{ top: `${(y(i, col.slots.length) / 1000) * 100}%` }}
                    >
                      {s.tie ? (
                        <TieCard
                          tie={s.tie}
                          club={club}
                          compDbId={compDbId}
                          flags={flags}
                          pens={pens}
                        />
                      ) : (
                        <div className="grid gap-1 rounded-lg border border-dashed border-border bg-surface/50 px-2.5 py-2 text-sm">
                          <ClubName side={s.a} flags={flags} mine={s.a?.club === club} />
                          <ClubName side={s.b} flags={flags} mine={s.b?.club === club} />
                        </div>
                      )}
                    </div>
                  ),
                )}
              </div>
            </section>
          </div>
        ))}
      </div>
    </div>
  )
}

const ZONE = {
  direct: 'border-l-2 border-l-emerald-400',
  playoff: 'border-l-2 border-l-sky-400',
  out: 'border-l-2 border-l-transparent',
}

/** A league phase: the table (with its zones), and each matchday's games. */
function LeaguePhase({
  file,
  comp,
  fixtures,
  flags,
  zones,
}: {
  file: CompetitionsFile
  comp: SaveCompetition
  fixtures: Fixture[]
  flags: boolean
  zones: { direct: number; playoff: number } | null
}) {
  const [view, setView] = useUrlState<'table' | 'matchdays'>(
    'phase-view',
    'table',
    oneOf({ table: true, matchdays: true }),
  )
  const mds = matchdayCount(fixtures)
  const lastPlayed = fixtures
    .filter((f) => f.played)
    .reduce((m, f) => Math.max(m, matchdayOf(f)), 1)
  const [md, setMd] = useUrlState<number>('md', lastPlayed, NUM)
  const rows = useMemo(() => leaguePhaseTable(fixtures, file.squads), [fixtures, file.squads])
  const info = useMemo(() => {
    const m = new Map<number, { nation?: number | null; crest?: number | null }>()
    for (const f of fixtures) {
      if (f.home !== null) m.set(f.home, { nation: f.homeNation, crest: f.homeId })
      if (f.away !== null) m.set(f.away, { nation: f.awayNation, crest: f.awayId })
    }
    return m
  }, [fixtures])
  const zoneOf = (pos: number) =>
    !zones
      ? null
      : pos <= zones.direct
        ? 'direct'
        : pos <= zones.direct + zones.playoff
          ? 'playoff'
          : 'out'
  return (
    <section className="grid gap-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Tabs
            value={view}
            onChange={setView}
            options={[
              ['table', 'Table'],
              ['matchdays', 'Matchdays'],
            ]}
          />
        </div>
        <span className="mb-3">
          <InfoTip
            label="Teams level on points"
            text={
              <span className="grid gap-1">
                <span>Teams level on points, UEFA&apos;s rules (Article 18):</span>
                <span>
                  1. Goal difference · 2. Goals scored · 3. Away goals · 4. Wins · 5. Away wins
                </span>
                <span>
                  Once every game is played: 6. Opponents&apos; points · 7. Opponents&apos; goal
                  difference · 8. Opponents&apos; goals · 9. Fewer disciplinary points (yellow 1,
                  red 3; only when FM kept the match reports)
                </span>
                <span className="text-muted">
                  Still level: by name (UEFA then uses the club coefficient, not in the save).
                </span>
              </span>
            }
          />
        </span>
        {zones && (
          <span className="mb-3">
            <InfoTip
              label="About the zones"
              text={
                <span className="grid gap-1">
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-1 rounded bg-emerald-400" /> 1–{zones.direct}: straight
                    to the next round
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-1 rounded bg-sky-400" /> {zones.direct + 1}–
                    {zones.direct + zones.playoff}: play-offs
                  </span>
                  <span>{zones.direct + zones.playoff + 1} and below: out</span>
                  <span className="text-muted">
                    Taken from the rounds after the league phase in your save; before they are
                    drawn, the Champions League&apos;s 8 and 16.
                  </span>
                </span>
              }
            />
          </span>
        )}
      </div>
      {view === 'table' ? (
        <>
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
                {rows.map((r) => {
                  const z = zoneOf(r.position)
                  const nextZone = zoneOf(r.position + 1)
                  return (
                    <tr
                      key={r.club}
                      className={clsx(
                        'text-center',
                        z && nextZone && z !== nextZone
                          ? 'border-b-2 border-b-border'
                          : 'border-b border-b-border/50',
                        r.club === file.club && 'bg-accent/10 font-semibold',
                      )}
                    >
                      <td className={clsx('px-2 py-1.5 text-right text-muted', z && ZONE[z])}>
                        {r.position}
                      </td>
                      <td className="px-2 py-1.5 text-left">
                        <span className="flex min-w-0 items-center gap-2">
                          <Emblem kind="club" id={info.get(r.club)?.crest} fallback />
                          <span className="max-w-44 truncate">{r.short}</span>
                          {flags && (
                            <Emblem
                              kind="flag"
                              id={info.get(r.club)?.nation}
                              className={SMALL_FLAG}
                              fallback
                            />
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">{r.played}</td>
                      <td className="px-2 py-1.5">{r.won}</td>
                      <td className="px-2 py-1.5">{r.drawn}</td>
                      <td className="px-2 py-1.5">{r.lost}</td>
                      <td className="hidden px-2 py-1.5 sm:table-cell">{r.gf}</td>
                      <td className="hidden px-2 py-1.5 sm:table-cell">{r.ga}</td>
                      <td className="px-2 py-1.5">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                      <td className="px-2 py-1.5 font-bold">{r.points}</td>
                      <td className="hidden px-2 py-1.5 md:table-cell">
                        <span className="flex gap-0.5">
                          {r.form.map((o, i) => (
                            <ResultBadge key={i} r={o} />
                          ))}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: mds }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setMd(n)}
                aria-pressed={n === md}
                className={clsx(
                  'min-h-9 min-w-11 rounded-lg border px-2 text-sm',
                  n === md
                    ? 'border-accent bg-accent/15 font-semibold'
                    : 'border-border bg-surface text-muted hover:text-text',
                )}
              >
                MD{n}
              </button>
            ))}
          </div>
          <div className="grid gap-0.5 card p-2 lg:grid-cols-2 lg:gap-x-4">
            {fixtures
              .filter((f) => matchdayOf(f) === md)
              .map((f, i) => (
                <FixtureRow
                  key={i}
                  f={f}
                  club={file.club}
                  compDbId={comp.databaseId}
                  flags={flags}
                />
              ))}
          </div>
        </div>
      )}
    </section>
  )
}
