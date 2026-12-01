import { clsx } from 'clsx'
import { TEXT, useUrlState } from '../../lib/urlState'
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
import { PizzaChart } from '../PizzaChart'
import { ProfileSelect } from '../ProfileSelect'
import { useCurrentCareer } from '../../lib/career'
import { seasonText } from '../../data/seasons'
import { useSeasonStats, useStatsSeasons } from '../../world/hooks'
import {
  METRICS,
  STAT_GROUPS,
  STAT_INFO,
  STAT_KINDS,
  formatMetric,
  metricValue,
  statsIndex,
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
  const [kind, setKind] = useUrlState<StatKind>('stats-kind', 'overall', TEXT as never)
  const { data: file, isPending, error } = useSeasonStats(career.id, season)
  const minMinutes = config.pizza.minMinutes
  const s = useMemo(() => (file ? statsIndex(file, kind).get(uid) : undefined), [file, kind, uid])
  // His stat profiles (roles and positions he plays): percentiles against that pool
  const profiles = useMemo(() => {
    if (!file || !pool || !s) return []
    const index = statsIndex(file, kind)
    return config.statProfiles
      .filter((p) => fitsProfile(p, positions ?? null))
      .map((p) => ({ p, score: profileScores(p, pool, index, minMinutes).get(uid) }))
  }, [file, pool, s, kind, config.statProfiles, positions, uid, minMinutes])
  // Pizza: one profile (his first by default), percentiles against its pool
  const [pizzaId, setPizzaId] = useUrlState<string | null>('pizza', null)
  const pizzaProfile =
    config.statProfiles.find((p) => p.id === pizzaId) ??
    profiles[0]?.p ??
    config.statProfiles[0] ??
    null
  const pizza = useMemo(() => {
    if (!file || !pool || !s || !pizzaProfile) return null
    const { parts, poolSize } = pizzaParts(
      pizzaProfile,
      [uid],
      pool,
      statsIndex(file, kind),
      minMinutes,
      config.pizza.pool === 'league' ? league : null,
    )
    const mine = parts.get(uid) ?? []
    return { parts: mine, poolSize, score: pizzaScore(mine) }
  }, [file, pool, s, pizzaProfile, uid, kind, minMinutes, config.pizza.pool, league])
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
    }).filter((g) => !(g.name === 'Goalkeeping' && g.empty))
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
          {/* Jump to a box */}
          <nav className="flex flex-wrap gap-1.5" aria-label="Stat boxes">
            {groups.map((g) => (
              <a
                key={g.name}
                href={`#stats-${slug(g.name)}`}
                onClick={(e) => {
                  e.preventDefault()
                  document
                    .getElementById(`stats-${slug(g.name)}`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }}
                className="min-h-8 rounded-full border border-border px-3 py-1 text-xs text-muted hover:text-text"
              >
                {g.name}
              </a>
            ))}
          </nav>
          {pizza && pizzaProfile && (
            <div className="max-w-xl">
              <PizzaChart
                title="Pizza"
                action={<ProfileSelect value={pizzaProfile.id} onChange={setPizzaId} />}
                slices={pizzaSlices(pizzaProfile)}
                series={[{ name, color: '#4aa3ff', parts: pizza.parts, score: pizza.score }]}
                colors={config.pizza.colors}
                note={`Percentiles against ${pizza.poolSize} players who play ${pizzaProfile.name} positions with at least ${minMinutes} minutes${config.pizza.pool === 'league' && league ? ' in his league' : ''} (Settings > Pizza charts).`}
              />
            </div>
          )}
          {profiles.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {profiles.map(({ p, score }) => (
                <section
                  key={p.id}
                  className="min-w-0 self-start rounded-xl border border-border bg-surface p-4"
                >
                  <h2 className="mb-1.5 flex items-baseline justify-between gap-2 text-[11px] font-semibold tracking-wide text-muted uppercase">
                    <span className="truncate">
                      {p.kind === 'position' ? 'Position' : 'Role'} · {p.name}
                    </span>
                    {score && (
                      <span className={clsx('text-base', scoreTextColor(score.score))}>
                        {score.score}
                      </span>
                    )}
                  </h2>
                  {!score ? (
                    <p className="text-sm text-muted">
                      Fewer than {minMinutes} minutes: not compared yet.
                    </p>
                  ) : (
                    <table className="w-full text-sm tabular-nums">
                      <tbody>
                        {score.parts.map((x) => (
                          <tr key={x.key} className="border-t border-border/40">
                            <td className="py-1.5 pr-2 text-muted">{metricLabel(x.key)}</td>
                            <td className="py-1.5 text-right">{formatMetric(x.key, x.value)}</td>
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
                                  <span className="w-6 text-right text-xs text-muted">{x.pct}</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {groups.map((g) => (
              <section
                key={g.name}
                id={`stats-${slug(g.name)}`}
                className="min-w-0 scroll-mt-24 self-start rounded-xl border border-border bg-surface p-4"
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
          </div>
        </>
      )}
    </div>
  )
}
