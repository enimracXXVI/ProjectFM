/**
 * Past seasons' stats from the save's own player history (FM keeps each finished season).
 * The save reader gives a year per archived season without saying whether it is the year the
 * season starts or ends, so it is lined up with the season just finished: the most recent year
 * the user's own players have archived stats in.
 */
import type { Career } from '../data/db'
import type { SaveHistory } from '../import/readSave'
import { listStatsSeasons, uploadSeasonStats } from './storage'

export interface HistoryResult {
  stored: { season: number; players: number }[]
  /** Why nothing (or not everything) was stored. */
  note: string | null
}

/** How many years to add to a history year to get the season's start year (null: unclear). */
export function historyOffset(latestMine: number | null, season: number): number | null {
  if (latestMine === null) return null
  if (latestMine === season - 1) return 0
  if (latestMine === season) return -1
  return null
}

/**
 * Stores past seasons from the history: the season just finished always (the history has it
 * whole), older ones only when the app has none.
 */
export async function storeHistory(
  career: Career,
  season: number | null,
  history: SaveHistory | null,
  error?: string,
): Promise<HistoryResult> {
  if (!history) return { stored: [], note: error ?? 'the save reader gave no history' }
  if (season === null) return { stored: [], note: 'the save’s season is not known' }
  const offset = historyOffset(history.latestMine, season)
  if (offset === null)
    return {
      stored: [],
      note:
        history.latestMine === null
          ? 'no archived stats for your players'
          : `its latest year (${history.latestMine}) does not line up with this season`,
    }
  const have = new Set(await listStatsSeasons(career.id))
  const stored: HistoryResult['stored'] = []
  for (const y of [...history.years].sort((a, b) => b.year - a.year)) {
    const start = y.year + offset
    if (start >= season) continue
    if (start !== season - 1 && have.has(start)) continue
    await uploadSeasonStats(career.id, start, y.blob)
    stored.push({ season: start, players: y.players })
  }
  return { stored, note: null }
}
