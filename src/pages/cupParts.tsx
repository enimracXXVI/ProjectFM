import { clsx } from 'clsx'
import { Check } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Emblem } from '../components/Emblem'
import { leagueTable, matchdayCount, matchdayOf } from '../competitions/league'
import type { CompetitionsFile, Fixture, SaveCompetition } from '../competitions/types'
import {
  fixtureKey,
  goalsOf,
  isInternational,
  tieWinner,
  type CupRound,
  type Tie,
} from '../competitions/view'
import { NUM, TEXT, useUrlState } from '../lib/urlState'
import { FixtureRow, ResultBadge, Tabs } from './competitionParts'

const fmtDate = (d: string | null) =>
  d
    ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    : ''

/** Rounds that share a name (e.g. both paths of a qualifying round) shown together. */
interface RoundGroup {
  key: string
  name: string
  date: string | null
  /** One per path; a single entry when the round is not split. */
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

/** A cup's rounds: a menu of rounds, then the chosen one as tie cards or a league phase. */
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
  // Open on the round the club last played in (or plays next), else the latest with results
  const mineIn = (g: RoundGroup) =>
    g.parts.some(({ round }) =>
      [...(round.league ?? []), ...round.ties.flatMap((t) => t.legs)].some(
        (f) => f.home === file.club || f.away === file.club,
      ),
    )
  const played = (g: RoundGroup) =>
    g.parts.some(({ round }) =>
      [...(round.league ?? []), ...round.ties.flatMap((t) => t.legs)].some((f) => f.played),
    )
  const fallback =
    groups.filter((g) => mineIn(g) && played(g)).at(-1)?.key ??
    groups.filter(played).at(-1)?.key ??
    groups[0]?.key ??
    ''
  const [picked, setPicked] = useUrlState<string>('round', fallback, TEXT as never)
  const current = groups.find((g) => g.key === picked) ?? groups.find((g) => g.key === fallback)
  if (!current) return <p className="text-sm text-muted">No rounds yet.</p>
  return (
    <div className="grid gap-4">
      {/* Round menu */}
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
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
    </div>
  )
}

/** One tie, scoreboard style: a line per club, a column per leg, the aggregate last. */
function TieCard({
  tie,
  club,
  compDbId,
  flags,
}: {
  tie: Tie
  club: number
  compDbId: number | null
  flags: boolean
}) {
  const legs = [...tie.legs].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  const two = legs.length > 1
  const winner = tieWinner(tie)
  const mine = tie.a.club === club || tie.b.club === club
  const pens = legs.find((l) => l.pens)
  const cols = two
    ? 'grid-cols-[minmax(0,1fr)_2rem_2rem_2.5rem]'
    : 'grid-cols-[minmax(0,1fr)_2.5rem]'
  const side = (s: Tie['a'], i: 0 | 1) => {
    const won = winner !== null && winner === s.club
    const lost = winner !== null && winner !== s.club
    return (
      <div className={clsx('grid items-center gap-1', cols)}>
        <span
          className={clsx(
            'flex min-w-0 items-center gap-2',
            won && 'font-semibold',
            lost && 'text-muted',
            s.club === club && 'text-accent',
          )}
        >
          <Emblem kind="club" id={s.club} className="size-6 object-contain" fallback />
          {flags && <Emblem kind="flag" id={s.nation} fallback />}
          <span className="truncate">{s.name}</span>
          {won && <Check className="size-3.5 shrink-0 text-emerald-400" aria-label="through" />}
        </span>
        {legs.map((l, k) =>
          two ? (
            <LegCell key={k} f={l} compDbId={compDbId} mine={mine}>
              {goalsOf(l, s.club) ?? ''}
            </LegCell>
          ) : null,
        )}
        <LegCell f={two ? null : legs[0]} compDbId={compDbId} mine={mine} strong>
          {tie.agg ? tie.agg[i] : two ? '' : ''}
          {pens?.pens && (
            <sup className="ml-0.5 text-[10px] font-normal text-muted">
              {pens.home === s.club ? pens.pens[0] : pens.pens[1]}
            </sup>
          )}
        </LegCell>
      </div>
    )
  }
  return (
    <article
      className={clsx(
        'grid gap-1.5 rounded-xl border bg-surface p-3 text-sm',
        mine ? 'border-accent/60 ring-1 ring-accent/30' : 'border-border',
      )}
    >
      <div className={clsx('grid gap-1 text-[10px] tracking-wide text-muted uppercase', cols)}>
        <span>
          {legs.map((l) => fmtDate(l.date)).join(' · ')}
          {!legs.some((l) => l.played) && legs[0]?.time ? ` · ${legs[0].time}` : ''}
        </span>
        {two &&
          legs.map((_, k) => (
            <span key={k} className="text-center">
              {k ? '2nd' : '1st'}
            </span>
          ))}
        <span className="text-center">{two ? 'Agg' : ''}</span>
      </div>
      {side(tie.a, 0)}
      {side(tie.b, 1)}
      {pens?.pens && (
        <p className="text-[11px] text-muted">
          {pens.pens[0]}–{pens.pens[1]} on penalties
        </p>
      )}
    </article>
  )
}

/** A score cell; a played game links to its match page. */
function LegCell({
  f,
  compDbId,
  mine,
  strong,
  children,
}: {
  f: Fixture | null
  compDbId: number | null
  mine: boolean
  strong?: boolean
  children: React.ReactNode
}) {
  const cls = clsx(
    'grid h-7 place-items-center rounded-md tabular-nums',
    strong ? 'bg-surface-2 font-bold' : 'text-muted',
  )
  if (f?.played && (mine || f.events?.length || f.pens))
    return (
      <Link
        to={`/competitions/${compDbId}/match/${fixtureKey(f)}?season=${f.season ?? ''}`}
        className={clsx(cls, 'hover:ring-1 hover:ring-accent')}
      >
        {children}
      </Link>
    )
  return <span className={cls}>{children}</span>
}

/** A league phase: the table, and each matchday's games. */
function LeaguePhase({
  file,
  comp,
  fixtures,
  flags,
}: {
  file: CompetitionsFile
  comp: SaveCompetition
  fixtures: Fixture[]
  flags: boolean
}) {
  const [view, setView] = useUrlState<'table' | 'matchdays'>('phase-view', 'table', TEXT as never)
  const mds = matchdayCount(fixtures)
  const lastPlayed = fixtures
    .filter((f) => f.played)
    .reduce((m, f) => Math.max(m, matchdayOf(f)), 1)
  const [md, setMd] = useUrlState<number>('md', lastPlayed, NUM)
  const rows = useMemo(() => leagueTable(fixtures), [fixtures])
  const nation = useMemo(() => {
    const m = new Map<number, number | null | undefined>()
    for (const f of fixtures) {
      if (f.home !== null) m.set(f.home, f.homeNation)
      if (f.away !== null) m.set(f.away, f.awayNation)
    }
    return m
  }, [fixtures])
  return (
    <section className="grid gap-3">
      <Tabs
        value={view}
        onChange={setView}
        options={[
          ['table', 'Table'],
          ['matchdays', 'Matchdays'],
        ]}
      />
      {view === 'table' ? (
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
                  <td className="px-2 py-1.5 text-right text-muted">{r.position}</td>
                  <td className="px-2 py-1.5 text-left">
                    <span className="flex min-w-0 items-center gap-2">
                      <Emblem kind="club" id={r.club} fallback />
                      {flags && <Emblem kind="flag" id={nation.get(r.club)} fallback />}
                      <span className="max-w-44 truncate">{r.short}</span>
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
              ))}
            </tbody>
          </table>
        </div>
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
          <div className="grid gap-0.5 rounded-xl border border-border bg-surface p-2 lg:grid-cols-2 lg:gap-x-4">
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
