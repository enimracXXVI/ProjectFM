import { useQueries, useQuery } from '@tanstack/react-query'
import type { CompetitionsFile } from './types'
import { listSeasons, loadSeason } from './storage'
import { onlySeason, seasonsIn } from './split'

/** A season to show, and the stored file its fixtures are in. */
export interface SeasonEntry {
  season: number
  updatedAt: string
  /** The stored season file holding it: the same season, or (a new season the save already
   * has fixtures for, before its own file is made at an import) an earlier one. */
  source: number
}

/**
 * Seasons to show, newest first: every stored season, plus any season the newest stored
 * file already has fixtures for (Serie A's next calendar before the next import).
 */
export function useSeasons(careerId: string) {
  return useQuery({
    queryKey: ['competitions', careerId, 'seasons'],
    queryFn: async (): Promise<SeasonEntry[]> => {
      const stored = await listSeasons(careerId)
      const out: SeasonEntry[] = stored.map((s) => ({ ...s, source: s.season }))
      const newest = stored[0]
      if (newest) {
        const file = await loadSeason(careerId, newest.season, newest.updatedAt)
        for (const s of seasonsIn(file))
          if (!out.some((o) => o.season === s))
            out.push({ season: s, updatedAt: newest.updatedAt, source: newest.season })
      }
      return out.sort((a, b) => b.season - a.season)
    },
    retry: 1,
  })
}

const load = async (careerId: string, s: SeasonEntry) =>
  onlySeason(await loadSeason(careerId, s.source, s.updatedAt), s.season)

/** A season's competitions (the latest when `season` is null). */
export function useCompetitions(careerId: string, season: number | null) {
  const seasons = useSeasons(careerId)
  const list = seasons.data ?? []
  const chosen = list.find((s) => s.season === season) ?? list[0]
  const file = useQuery({
    queryKey: ['competitions', careerId, chosen?.season, chosen?.source, chosen?.updatedAt],
    // Each season shows only its own fixtures, whichever file holds them
    queryFn: () => load(careerId, chosen!),
    enabled: !!chosen,
    staleTime: Infinity,
    retry: 1,
  })
  return {
    seasons: list,
    season: chosen?.season ?? null,
    data: file.data,
    isPending: seasons.isPending || (!!chosen && file.isPending),
    error: seasons.error ?? file.error,
  }
}

/** Every season (for records across seasons), oldest first. */
export function useAllCompetitions(careerId: string) {
  const seasons = useSeasons(careerId)
  const files = useQueries({
    queries: (seasons.data ?? []).map((s) => ({
      queryKey: ['competitions', careerId, s.season, s.source, s.updatedAt],
      queryFn: () => load(careerId, s),
      staleTime: Infinity,
    })),
  })
  const data = files.map((f) => f.data).filter((f): f is CompetitionsFile => !!f)
  return {
    data: data.sort((a, b) => (a.season ?? 0) - (b.season ?? 0)),
    isPending: seasons.isPending || files.some((f) => f.isPending),
    error: seasons.error ?? files.find((f) => f.error)?.error ?? null,
  }
}
