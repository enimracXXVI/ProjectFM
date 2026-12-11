import { useQueries, useQuery } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import {
  SOURCE_NAMES,
  lineFor,
  myLeagueId,
  nearLevelIds,
  topLeagueIds,
  profileLines,
  worldBenchmarks,
  type Line,
  type Target,
  type WorldBenchmarks,
} from './benchmarks'
import type { StatProfile } from './profiles'
import { useConfig } from '../lib/config'
import { loadCaHistory } from './caHistory'
import { mergeSameLeagues, withLevels } from './leagues'
import type { WorldFile } from './world'
import {
  listStatsSeasons,
  loadSeasonStats,
  loadTopLeagues,
  loadWorld,
  loadWorldStaff,
  type LoadedWorld,
} from './storage'

/** One row per player (files imported before reader 34 can list a player twice). */
function oneRowEach(file: WorldFile): WorldFile {
  const seen = new Set<number>()
  const rows = file.rows.filter((r) => !seen.has(r[0]) && (seen.add(r[0]), true))
  return rows.length === file.rows.length ? file : { ...file, rows }
}

/** The world database, one row per player, same-named leagues as one. */
export function useWorld(careerId: string) {
  const { competitions, leagueLevel } = useConfig()
  const select = useCallback(
    (w: LoadedWorld | null) =>
      w && {
        ...w,
        file: withLevels(mergeSameLeagues(oneRowEach(w.file), competitions), leagueLevel),
      },
    [competitions, leagueLevel],
  )
  return useQuery({
    queryKey: ['world', careerId],
    queryFn: () => loadWorld(careerId),
    staleTime: Infinity,
    retry: 1,
    select,
  })
}

/** The world database as the save gave it. */
export function useRawWorld(careerId: string) {
  return useQuery({
    queryKey: ['world', careerId],
    queryFn: () => loadWorld(careerId),
    staleTime: Infinity,
    retry: 1,
  })
}

/** Seasons with every player's stats stored, newest first. */
export function useStatsSeasons(careerId: string) {
  return useQuery({
    queryKey: ['statsSeasons', careerId],
    queryFn: () => listStatsSeasons(careerId),
    staleTime: 60_000,
  })
}

/** One season's stats of every player (null season: none). */
export function useSeasonStats(careerId: string, season: number | null) {
  return useQuery({
    queryKey: ['seasonStats', careerId, season],
    queryFn: () => (season === null ? null : loadSeasonStats(careerId, season)),
    enabled: season !== null,
    staleTime: Infinity,
    retry: 1,
  })
}

/** Every player's CA per season (CA swings); empty until an import stores it. */
export function useCaHistory(careerId: string) {
  return useQuery({
    queryKey: ['caHistory', careerId],
    queryFn: () => loadCaHistory(careerId),
    staleTime: Infinity,
    retry: 1,
  })
}

/** Every staff profile in the save (World Staff); null when none has been imported yet. */
export function useWorldStaff(careerId: string) {
  return useQuery({
    queryKey: ['worldStaff', careerId],
    queryFn: () => loadWorldStaff(careerId),
    staleTime: Infinity,
    retry: 1,
  })
}

/** Each season's top leagues (benchmarks from the user's world). */
export function useTopLeagues(careerId: string) {
  return useQuery({
    queryKey: ['topLeagues', careerId],
    queryFn: () => loadTopLeagues(careerId),
    staleTime: 60_000,
  })
}

export interface Benchmarks {
  /** Average and elite of a figure for a group, from the source picked in Settings. */
  line: (group: string | null | undefined, key: string, low: boolean) => Line | null
  source: 'pdf' | 'world'
  /** The world source as worked out (null while loading or with the PDF source). */
  world: WorldBenchmarks | null
  loading: boolean
  /**
   * The leagues whose regulars players are ranked against: the top leagues, or the leagues
   * at your league's level (they set the lines too). Null when not known (everyone).
   */
  within: ReadonlySet<number> | null
  /** Your league and the leagues compared with, by id (shown in the filter). */
  levelLeagues: number[]
  myLeague: number | null
}

/**
 * The benchmark lines for the whole app. With the world source, every stored season is opened
 * (from this device when current) and pooled.
 */
export function useBenchmarks(careerId: string): Benchmarks {
  const { benchmarks: stored, pizza } = useConfig()
  const atLevel = stored.scope === 'level'
  // Your league's level is always measured with lines from the save
  const benchmarks = useMemo(
    () => (atLevel ? { ...stored, source: 'world' as const } : stored),
    [stored, atLevel],
  )
  const isWorld = benchmarks.source === 'world'
  const world = useWorld(careerId)
  const file = world.data?.file
  const myLeague = useMemo(() => (file ? myLeagueId(file.rows, file.meta.myClub) : null), [file])
  const levelLeagues = useMemo(
    () => (atLevel && file ? nearLevelIds(file.leagues, myLeague, benchmarks.topLeagues) : []),
    [atLevel, file, myLeague, benchmarks.topLeagues],
  )
  const seasons = useStatsSeasons(careerId)
  const top = useTopLeagues(careerId)
  // The top leagues players are ranked against: the latest stored season's (Settings ›
  // Benchmarks), else today's strongest
  const topNow = useMemo(() => {
    const years = Object.keys(top.data ?? {})
      .filter((y) => top.data?.[y]?.length)
      .sort((a, b) => Number(b) - Number(a))
    return years.length
      ? top.data![years[0]]
      : file
        ? topLeagueIds(file.leagues, benchmarks.topLeagues)
        : []
  }, [top.data, file, benchmarks.topLeagues])
  // The same leagues set the lines and rank the players
  const within = useMemo(() => {
    const ids = atLevel ? levelLeagues : topNow
    return ids.length ? new Set(ids) : null
  }, [atLevel, levelLeagues, topNow])
  const files = useQueries({
    queries: (isWorld ? (seasons.data ?? []) : []).map((season) => ({
      queryKey: ['seasonStats', careerId, season],
      queryFn: () => loadSeasonStats(careerId, season),
      staleTime: Infinity,
      retry: 1,
    })),
  })
  const ready = files.every((f) => !f.isPending)
  const fileData = files.map((f) => f.data)
  const key = fileData.map((f) => (f ? f.rows.length : 0)).join(',')
  const computed = useMemo(() => {
    if (!isWorld || !ready || !world.data || !seasons.data || !top.data) return null
    return worldBenchmarks(
      seasons.data.flatMap((season, i) => {
        const file = fileData[i]
        return file
          ? [{ season, file, top: atLevel ? levelLeagues : top.data[String(season)] }]
          : []
      }),
      world.data.file.rows,
      benchmarks,
      pizza.regularPct,
    )
    // fileData changes identity each render; `key` tracks the files themselves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isWorld,
    ready,
    world.data,
    seasons.data,
    top.data,
    benchmarks,
    pizza.regularPct,
    key,
    atLevel,
    levelLeagues,
  ])
  const line = useCallback(
    (group: string | null | undefined, k: string, low: boolean) =>
      lineFor(benchmarks, computed, group, k, low),
    [benchmarks, computed],
  )
  return {
    line,
    source: benchmarks.source,
    world: computed,
    loading: isWorld && !computed,
    within,
    levelLeagues,
    myLeague,
  }
}

/** A profile's benchmark lines and targets, for its pizza and tables. */
export function useProfileBench(
  careerId: string,
  profile: StatProfile | null,
): {
  lines: (Line | null)[]
  targets: (Target | undefined)[]
  source: string
  within: ReadonlySet<number> | null
} {
  const { benchmarks } = useConfig()
  const { line, source, within } = useBenchmarks(careerId)
  return useMemo(
    () => ({
      lines: profile ? profileLines(profile, benchmarks.groups, line) : [],
      targets: profile ? profile.metrics.map((m) => m.target) : [],
      source:
        benchmarks.scope === 'level'
          ? `${SOURCE_NAMES[source]} · your league's level`
          : SOURCE_NAMES[source],
      within,
    }),
    [profile, benchmarks.groups, benchmarks.scope, line, source, within],
  )
}
