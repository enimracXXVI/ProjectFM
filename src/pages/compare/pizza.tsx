import { FLOOR_MINUTES, regulars } from '../../world/regulars'
import { useMemo, type ReactNode } from 'react'
import { useUrlState, oneOf } from '../../lib/urlState'
import { PizzaChart } from '../../components/PizzaChart'
import { ChartCard } from '../../components/ChartFrame'
import { ProfileSelect } from '../../components/ProfileSelect'
import { pizzaParts, pizzaScore, pizzaSlices } from '../../world/pizza'
import { fitsProfile } from '../../world/profiles'
import { useProfileBench, useSeasonStats, useStatsSeasons } from '../../world/hooks'
import { STAT_KINDS, statsIndex, type StatKind } from '../../world/stats'
import { seasonText } from '../../data/seasons'
import { useWorld } from '../../world/hooks'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { type Series } from './CompareRows'

/**
 * Everyone on one pizza for one stat profile: the first player filled, the others as lines.
 * Season stats from the save imports, percentiles against the profile's pool.
 */
export function useComparePizza(series: Series[]): { controls: ReactNode; chart: ReactNode } {
  const config = useConfig()
  const career = useCurrentCareer()
  const world = useWorld(career.id).data?.file
  const { data: seasons } = useStatsSeasons(career.id)
  const [picked, setPicked] = useUrlState<number | null>('stats-season', null)
  const season = picked ?? seasons?.[0] ?? null
  const [kind, setKind] = useUrlState<StatKind>(
    'stats-kind',
    'overall',
    oneOf({ overall: true, league: true, cup: true, continental: true }),
  )
  const { data: file, isPending } = useSeasonStats(career.id, season)
  const [pizzaId, setPizzaId] = useUrlState<string | null>('pizza', null)
  const first = series[0]?.player
  const profile =
    config.statProfiles.find((p) => p.id === pizzaId) ??
    config.statProfiles.find((p) => fitsProfile(p, first?.positions ?? null)) ??
    config.statProfiles[0] ??
    null
  const pool = useMemo(
    () =>
      world?.rows.map((r) => ({
        id: r[0],
        positions: r[7],
        league: r[28] ?? null,
        women: r[30] === 1,
      })) ?? [],
    [world],
  )
  const ids = series.map((s) => s.player.fm_uid)
  const league =
    config.pizza.pool === 'league' && first?.fm_uid != null
      ? (world?.rows.find((r) => r[0] === first.fm_uid)?.[28] ?? null)
      : null
  const bench = useProfileBench(career.id, profile)
  const reg = useMemo(() => {
    if (!file) return null
    const leagueNow = new Map(pool.map((p) => [p.id, p.league]))
    return regulars(
      statsIndex(file, kind),
      config.pizza.regularPct,
      file,
      (id) => leagueNow.get(id),
      bench.within,
    )
  }, [file, kind, pool, config.pizza.regularPct, bench.within])
  const result = useMemo(() => {
    if (!file || !profile || !reg) return null
    return pizzaParts(
      profile,
      ids.filter((x): x is number => x != null),
      pool,
      statsIndex(file, kind),
      reg,
      league,
      bench.lines,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, profile, ids.join(','), pool, kind, reg, league, bench.lines])
  const select = 'min-h-9 rounded-lg border border-border bg-surface-2 px-2 text-sm font-normal'
  if (!seasons?.length)
    return {
      controls: null,
      chart: (
        <ChartCard title="Season stats">
          <p className="text-sm text-muted">
            No season stats yet. They are stored for every player from the next save import on.
          </p>
        </ChartCard>
      ),
    }
  if (!profile) return { controls: null, chart: null }
  const pizzaSeries = series.map((s) => {
    const found = s.player.fm_uid != null ? result?.parts.get(s.player.fm_uid) : undefined
    const parts = found ?? profile.metrics.map(() => ({ value: null, pct: null }))
    const none = !isPending && parts.every((x) => x.pct === null)
    return {
      name: none ? `${s.name} (no stats)` : s.name,
      color: s.color,
      parts,
      score: pizzaScore(parts),
    }
  })
  return {
    controls: (
      <>
        <ProfileSelect value={profile.id} onChange={setPizzaId} />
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
      </>
    ),
    chart: (
      <PizzaChart
        title={profile.name}
        slices={pizzaSlices(profile)}
        series={pizzaSeries}
        colors={config.pizza.colors}
        bench={result ? { ...bench, marks: result.marks } : undefined}
        note={
          isPending
            ? 'Opening the season stats…'
            : `${seasonText(season!)}, ${STAT_KINDS.find(([k]) => k === kind)?.[1] ?? kind}. Percentiles against ${result?.poolSize ?? 0} regulars who play ${profile.name} positions${league ? ` in ${first?.name ?? 'the first player'}'s league` : ''} (${config.pizza.regularPct}% of their league's busiest player's minutes). A player with few minutes counts partly at the regulars' average; under ${FLOOR_MINUTES} minutes he has no slice.`
        }
      />
    ),
  }
}
