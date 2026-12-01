import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useConfig } from '../lib/config'
import { withClubLeagues } from './leagues'
import {
  listStatsSeasons,
  loadSeasonStats,
  loadWorld,
  loadWorldStaff,
  type LoadedWorld,
} from './storage'

/** The world database, with the leagues set by hand in Settings > Club leagues. */
export function useWorld(careerId: string) {
  const { clubLeagues, competitions } = useConfig()
  const select = useCallback(
    (w: LoadedWorld | null) =>
      w && { ...w, file: withClubLeagues(w.file, clubLeagues, competitions) },
    [clubLeagues, competitions],
  )
  return useQuery({
    queryKey: ['world', careerId],
    queryFn: () => loadWorld(careerId),
    staleTime: Infinity,
    retry: 1,
    select,
  })
}

/** The world database as the save gave it (Settings > Club leagues lists what it lacks). */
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

/** Every staff profile in the save (World Staff); null when none has been imported yet. */
export function useWorldStaff(careerId: string) {
  return useQuery({
    queryKey: ['worldStaff', careerId],
    queryFn: () => loadWorldStaff(careerId),
    staleTime: Infinity,
    retry: 1,
  })
}
