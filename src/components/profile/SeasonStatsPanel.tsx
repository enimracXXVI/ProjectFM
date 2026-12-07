import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Masonry } from '../Masonry'
import { InfoTip } from '../ChartFrame'
import { clsx } from 'clsx'
import { needText, regulars } from '../../world/regulars'
import { useUrlState, oneOf } from '../../lib/urlState'
import { useMemo } from 'react'
import { scoreTextColor } from '../../lib/attributes'
import { useConfig } from '../../lib/config'
import { scoreColor } from '../../lib/roleFit'
import { fitsProfile, profileScores } from '../../world/profiles'
import {
  mostlyReserve,
  pizzaParts,
  pizzaScore,
  pizzaSlices,
  type PoolPlayer,
} from '../../world/pizza'
import { PizzaChart, VersusText } from '../PizzaChart'
import { profileLines, versus } from '../../world/benchmarks'
import { ProfileSelect } from '../ProfileSelect'
import { useCurrentCareer } from '../../lib/career'
import { seasonText } from '../../data/seasons'
import { useBenchmarks, useProfileBench, useSeasonStats, useStatsSeasons } from '../../world/hooks'
import {
  METRICS,
  STAT_GROUPS,
  STAT_INFO,
  STAT_KINDS,
  formatMetric,
  metricValue,
  statsIndex,
  type PlayerStats,
  type StatKind,
} from '../../world/stats'

const select = 'min-h-10 rounded-lg border border-border bg-surface-2 px-2 text-sm'
const metricLabel = (key: string) => METRICS.find((m) => m.key === key)?.label ?? key
const slug = (t: string) => t.toLowerCase().replace(/[^a-z]+/g, '-')

/** A player's season stats from the save imports: every figure, in boxes, with per 90. */
export function SeasonStatsPanel({
  uid,
  positions,
  pool,
  league = null,
  name = 'Player',
}: {
  uid: number
  /** The player's FM positions, for the stat profiles that compare him. */
  positions?: string | null
  /** Every player (id, positions, league) the profiles compare against. */
  pool?: PoolPlayer[]
  /** His league (FM database id), for pizzas measured within his league. */
  league?: number | null
  /** His name, beside his values. */
  name?: string
}) {
  const config = useConfig()
  const career = useCurrentCareer()
  const { data: seasons, isPending: listing } = useStatsSeasons(career.id)
  const [picked, setPicked] = useUrlState<number | null>('stats-season', null)
  const season = picked ?? seasons?.[0] ?? null
  const [kind, setKind] = useUrlState<StatKind>(
    'stats-kind',
    'overall',
    oneOf({ overall: true, league: true, cup: true, continental: true }),
  )
  const { data: file, isPending, error } = useSeasonStats(career.id, season)
  const s = useMemo(() => (file ? statsIndex(file, kind).get(uid) : undefined), [file, kind, uid])
  const { line, within } = useBenchmarks(career.id)
  // Who is a regular this season (his league's progress): the scale every comparison uses
  const reg = useMemo(() => {
    if (!file) return null
    const leagueNow = new Map((pool ?? []).map((p) => [p.id, p.league ?? null]))
    return regulars(
      statsIndex(file, kind),
      config.pizza.regularPct,
      file,
      (id) => leagueNow.get(id),
      within,
    )
  }, [file, kind, pool, config.pizza.regularPct, within])
  // His stat profiles (roles and positions he plays): percentiles against that pool
  const profiles = useMemo(() => {
    if (!file || !pool || !s || !reg) return []
    const index = statsIndex(file, kind)
    return config.statProfiles
      .filter((p) => fitsProfile(p, positions ?? null))
      .map((p) => ({ p, score: profileScores(p, pool, index, reg).get(uid) }))
  }, [file, pool, s, kind, config.statProfiles, positions, uid, reg])
  // Pizza: one profile (his first by default), percentiles against its pool
  const [pizzaId, setPizzaId] = useUrlState<string | null>('pizza', null)
  const pizzaProfile =
    config.statProfiles.find((p) => p.id === pizzaId) ??
    profiles[0]?.p ??
    config.statProfiles[0] ??
    null
  const bench = useProfileBench(career.id, pizzaProfile)
  const pizza = useMemo(() => {
    if (!file || !pool || !s || !pizzaProfile || !reg) return null
    const { parts, poolSize, marks } = pizzaParts(
      pizzaProfile,
      [uid],
      pool,
      statsIndex(file, kind),
      reg,
      config.pizza.pool === 'league' ? league : null,
      bench.lines,
    )
    const mine = parts.get(uid) ?? []
    return { parts: mine, poolSize, score: pizzaScore(mine), marks }
  }, [file, pool, s, pizzaProfile, uid, kind, reg, config.pizza.pool, league, bench.lines])
  // Boxes of rows: totals (with per 90 where it means something), then shares
  const groups = useMemo(() => {
    if (!s) return []
    return STAT_GROUPS.map((name) => {
      const totals = Object.entries(STAT_INFO).filter(([, i]) => i.group === name)
      const shares = METRICS.filter(
        (m) => m.group === name && !(m.key in STAT_INFO) && !m.key.endsWith('/90'),
      )
      return {
        name,
        per90: totals.some(([, i]) => i.per90),
        rows: [
          ...totals.map(([key, i]) => ({
            key,
            label: i.label,
            total: formatMetric(key, metricValue(s, key)),
            per90: i.per90 ? formatMetric(`${key}/90`, metricValue(s, `${key}/90`)) : '',
          })),
          ...shares.map((m) => ({
            key: m.key,
            label: m.label,
            total: formatMetric(m.key, metricValue(s, m.key)),
            per90: '',
          })),
        ],
        // Goalkeeping only for players with goalkeeping figures
        empty: totals.every(([key]) => !s[key]),
      }
    })
      .filter((g) => !(g.name === 'Goalkeeping' && g.empty))
      .concat(output(s))
  }, [s])

  if (listing) return <p className="text-sm text-muted">Loading…</p>
  if (!seasons?.length)
    return (
      <p className="text-sm text-muted">
        No season stats yet: they are stored for every player from the next save import on.
      </p>
    )
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Season"
          value={season ?? ''}
          onChange={(e) => setPicked(Number(e.target.value))}
          className={select}
        >
          {seasons.map((y) => (
            <option key={y} value={y}>
              {seasonText(y)}
            </option>
          ))}
        </select>
        <select
          aria-label="Competitions"
          value={kind}
          onChange={(e) => setKind(e.target.value as StatKind)}
          className={select}
        >
          {STAT_KINDS.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <p className="text-sm text-red-400">{error.message}</p>
      ) : isPending ? (
        <p className="text-sm text-muted">Opening the season stats…</p>
      ) : !s ? (
        <p className="text-sm text-muted">No minutes in these competitions this season.</p>
      ) : (
        <>
          {!s.minutes && (s.starts || s.substitute_appearances) ? (
            <p className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-muted">
              The save keeps no minutes for this season (FM keeps only appearances, goals and
              ratings for some leagues&apos; past seasons): per-90 figures and pizzas need minutes.
            </p>
          ) : null}
          {mostlyReserve(s) && (
            <p className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-sm text-sky-200">
              Most of these minutes ({Math.round(((s.reserve_minutes ?? 0) / s.minutes) * 100)}%)
              were for a reserve or youth team, so they are not compared with first-team players in
              the pizzas.
            </p>
          )}
          {/* Jump to a card: profiles (violet) then full stats (sky), like the cards */}
          <nav className="flex flex-wrap items-center gap-1.5" aria-label="Stat cards">
            {[
              ...profiles.map(({ p }) => ({
                id: `stats-profile-${p.id}`,
                label: p.name,
                type: 'profile' as const,
              })),
              ...groups.map((g) => ({
                id: `stats-${slug(g.name)}`,
                label: g.name,
                type: 'full' as const,
              })),
            ].map((c) => (
              <a
                key={c.id}
                href={`#${c.id}`}
                onClick={(e) => {
                  e.preventDefault()
                  jumpTo(c.id, c.type)
                }}
                className={clsx(
                  'min-h-8 rounded-full border px-3 py-1 text-xs hover:text-text',
                  CARD_TYPE[c.type].chip,
                )}
              >
                {c.label}
              </a>
            ))}
            <InfoTip
              label="About the stat cards"
              text={
                <>
                  <span className="font-semibold text-violet-300">Violet</span>: profile cards, his
                  percentiles against players of that position or role (Settings › Stat profiles).
                  <br />
                  <span className="font-semibold text-sky-300">Blue</span>: full stats, his totals
                  and per 90.
                </>
              }
            />
          </nav>
          {/* Row 1: the pizza in the first column, about two cards tall; the profile cards
              balanced in the other columns (same columns as the full stats below), and the gaps
              filled with his profile ranks and how he was used */}
          <Masonry
            leadWeight={16}
            weights={profiles.map(({ score }) => (score ? score.parts.length : 1) + 2)}
            fillers={fillers(profiles, s)}
            lead={
              pizza &&
              pizzaProfile && (
                <PizzaChart
                  action={<ProfileSelect value={pizzaProfile.id} onChange={setPizzaId} />}
                  slices={pizzaSlices(pizzaProfile)}
                  series={[{ name, color: '#4aa3ff', parts: pizza.parts, score: pizza.score }]}
                  colors={config.pizza.colors}
                  bench={{ ...bench, marks: pizza.marks }}
                  note={`Percentiles against ${pizza.poolSize} regulars who play ${pizzaProfile.name} positions${config.pizza.pool === 'league' && league ? ' in his league' : ''}. ${reg ? needText(reg, uid, s?.minutes) : ''} (Settings › Comparing players)`}
                />
              )
            }
          >
            {profiles.length > 0 &&
              profiles.map(({ p, score }) => {
                const lines = profileLines(p, config.benchmarks.groups, line)
                return (
                  <section
                    key={p.id}
                    id={`stats-profile-${p.id}`}
                    className={clsx('min-w-0 scroll-mt-24 card p-4', CARD_TYPE.profile.card)}
                  >
                    <h2 className="mb-1.5 flex items-baseline justify-between gap-2 text-[11px] font-semibold tracking-wide text-muted uppercase">
                      <span className="truncate">
                        {p.kind === 'position' ? 'Position' : 'Role'} · {p.name}
                      </span>
                      {score && (
                        <span className="flex shrink-0 items-center gap-0.5 normal-case">
                          {/* Not a full season's minutes yet: why, behind (i) */}
                          {score.trust < 1 && reg && (
                            <InfoTip
                              label="Partly his figures"
                              text={needText(reg, uid, s?.minutes)}
                            />
                          )}
                          <span className={clsx('text-base', scoreTextColor(score.score))}>
                            {score.score}
                          </span>
                        </span>
                      )}
                    </h2>
                    {!score ? (
                      <p className="text-sm text-muted">
                        {reg ? needText(reg, uid, s?.minutes) : 'Not compared yet.'}
                      </p>
                    ) : (
                      <table className="w-full text-sm tabular-nums">
                        <tbody>
                          {score.parts.map((x, i) => {
                            const v = versus(
                              x.value,
                              lines[i],
                              p.metrics[i]?.target,
                              !!p.metrics[i]?.low,
                            )
                            return (
                              <tr key={x.key} className="border-t border-border/40">
                                <td className="py-1.5 pr-2 text-muted">{metricLabel(x.key)}</td>
                                <td className="py-1.5 text-right">
                                  {formatMetric(x.key, x.value)}
                                </td>
                                <td
                                  className="w-12 py-1.5 pl-1 text-right text-xs"
                                  title={
                                    lines[i]
                                      ? `Average ${formatMetric(x.key, lines[i]!.avg)} · elite ${formatMetric(x.key, lines[i]!.elite)}`
                                      : undefined
                                  }
                                >
                                  {v ? <VersusText {...v} /> : ''}
                                </td>
                                <td className="w-24 py-1.5 pl-2">
                                  {x.pct !== null && (
                                    <span className="flex items-center gap-1.5">
                                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                                        <span
                                          className={clsx(
                                            'block h-full rounded-full',
                                            scoreColor(x.pct),
                                          )}
                                          style={{ width: `${x.pct}%` }}
                                        />
                                      </span>
                                      <span className="w-6 text-right text-xs text-muted">
                                        {x.pct}
                                      </span>
                                    </span>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    )}
                    <Link
                      to={`/world?${new URLSearchParams({
                        profile: p.id,
                        better: String(uid),
                        statKind: kind,
                        ...(season !== null ? { statsSeason: String(season) } : {}),
                      })}`}
                      className="mt-2 inline-flex min-h-9 items-center text-xs text-muted hover:text-text"
                    >
                      Find better players ›
                    </Link>
                  </section>
                )
              })}
          </Masonry>
          {/* Row 2: the full stats, balanced so every column ends on the same line */}
          <Masonry
            weights={groups.map((g) => g.rows.length + 2)}
            fixed={fixedLayout(groups.map((g) => g.name))}
          >
            {groups.map((g) => (
              <section
                key={g.name}
                id={`stats-${slug(g.name)}`}
                className={clsx('min-w-0 scroll-mt-24 card p-4', CARD_TYPE.full.card)}
              >
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="text-[11px] tracking-wide text-muted uppercase">
                      <th className="pb-1.5 text-left font-semibold">{g.name}</th>
                      <th className="w-16 pb-1.5 text-right font-semibold">Total</th>
                      {g.per90 && <th className="w-16 pb-1.5 text-right font-semibold">Per 90</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map((r) => (
                      <tr key={r.key} className="border-t border-border/40">
                        <td className="py-1.5 pr-2 text-muted">{r.label}</td>
                        <td className="py-1.5 text-right font-medium">{r.total}</td>
                        {g.per90 && <td className="py-1.5 text-right text-muted">{r.per90}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </Masonry>
        </>
      )}
    </div>
  )
}

/** The two kinds of stat card: profile percentiles and full stats, each with its colour. */
const CARD_TYPE = {
  profile: {
    chip: 'border-violet-400/50 text-violet-300',
    card: 'border-t-2 border-t-violet-400/70',
    flash: 'rgb(167 139 250 / 0.9)',
  },
  full: {
    chip: 'border-sky-400/50 text-sky-300',
    card: 'border-t-2 border-t-sky-400/70',
    flash: 'rgb(56 189 248 / 0.9)',
  },
}

/** Scrolls to a card and flashes its outline, so it is clear which one was picked. */
function jumpTo(id: string, type: keyof typeof CARD_TYPE) {
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  const glow = CARD_TYPE[type].flash
  el.animate(
    [
      { boxShadow: `0 0 0 0 ${glow}` },
      { boxShadow: `0 0 0 4px ${glow}`, offset: 0.15 },
      { boxShadow: `0 0 0 0 ${glow}`, offset: 0.4 },
      { boxShadow: `0 0 0 4px ${glow}`, offset: 0.55 },
      { boxShadow: '0 0 0 0 transparent' },
    ],
    { duration: 1400, easing: 'ease-out' },
  )
}

/**
 * Goal involvement worked out from his own figures, the card that fills the fourth column
 * (plain sums and divisions).
 */
function output(s: PlayerStats) {
  const v = (k: string) => metricValue(s, k) ?? 0
  const mins = s.minutes ?? 0
  const per90 = (x: number) => (mins ? ((x / mins) * 90).toFixed(2) : '–')
  const every = (x: number) => (x > 0 && mins ? `${Math.round(mins / x)}'` : '–')
  const ga = v('goals') + v('assists')
  const xgxa = v('expected_goals') + v('expected_assists')
  return {
    name: 'Output',
    per90: true,
    empty: false,
    rows: [
      { key: 'g+a', label: 'Goals + assists', total: String(ga), per90: per90(ga) },
      { key: 'xg+xa', label: 'xG + xA', total: xgxa.toFixed(2), per90: per90(xgxa) },
      { key: 'min/g', label: 'Minutes per goal', total: every(v('goals')), per90: '' },
      { key: 'min/ga', label: 'Minutes per goal or assist', total: every(ga), per90: '' },
    ],
  }
}

/** Four columns: the cards placed by hand, every column ending on the same line. */
const FOUR_COLUMNS = [
  ['Shooting', 'Discipline'],
  ['Defending', 'Aerial'],
  ['Passing', 'Ball carrying', 'Physical'],
  ['General', 'Creating', 'Output'],
]
function fixedLayout(names: string[]) {
  const all = FOUR_COLUMNS.flat()
  if (names.length !== all.length || !names.every((n) => all.includes(n))) return undefined
  return { 4: FOUR_COLUMNS.map((col) => col.map((n) => names.indexOf(n))) }
}

/** A small violet card of label / value lines, for the gaps beside the profile cards. */
function MiniCard({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return (
    <section className={clsx('min-w-0 card p-4', CARD_TYPE.profile.card)}>
      <h2 className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
        {title}
      </h2>
      <table className="w-full text-sm tabular-nums">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-t border-border/40">
              <td className="py-1.5 pr-2 text-muted">{label}</td>
              <td className="py-1.5 text-right font-medium">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

/** The cards that fill the gaps: his profile scores best first, then how he was used. */
function fillers(
  profiles: { p: { id: string; name: string }; score?: { score: number } }[],
  s: PlayerStats | undefined,
) {
  const out: { node: ReactNode; weight: number }[] = []
  const ranked = profiles.filter((x) => x.score).sort((a, b) => b.score!.score - a.score!.score)
  if (ranked.length >= 2)
    out.push({
      weight: ranked.length + 2,
      node: (
        <MiniCard
          key="ranks"
          title="Profile ranks"
          rows={ranked.map(({ p, score }) => [
            p.name,
            <span key={p.id} className={scoreTextColor(score!.score)}>
              {score!.score}
            </span>,
          ])}
        />
      ),
    })
  if (s) {
    const starts = s.starts ?? 0
    const subs = s.substitute_appearances ?? 0
    const apps = starts + subs
    const mins = s.minutes ?? 0
    out.push({
      weight: 5,
      node: (
        <MiniCard
          key="usage"
          title="How he was used"
          rows={[
            ['Appearances', apps],
            ['Started', apps ? `${Math.round((starts / apps) * 100)}%` : '–'],
            ['Minutes per appearance', apps && mins ? `${Math.round(mins / apps)}'` : '–'],
          ]}
        />
      ),
    })
  }
  return out
}
