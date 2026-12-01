/**
 * Past seasons' stats from the save's own player history (FM keeps each finished season).
 * The save reader gives a year per archived season without saying whether it is the year the
 * season starts or ends. Settings > Seasons says which; "auto" lines the most recent year the
 * user's own players have archived stats in up with the season just finished.
 */
import type { Career } from '../data/db'
import type { SaveHistory } from '../import/readSave'
import { listStatsFiles, uploadSeasonStats } from './storage'

export type HistoryYear = 'auto' | 'start' | 'end'

export interface HistoryLine {
  /** The year as the save keeps it. */
  year: number
  /** The season it was stored as (start year); null when not stored as a past season. */
  season: number | null
  players: number
  mine: number
  /** What happened to it. */
  done: 'stored' | 'kept' | 'this season'
}

export interface HistoryResult {
  lines: HistoryLine[]
  /** How the years were read: "start", "end" (or why none were stored). */
  note: string | null
  mapping: 'start' | 'end' | null
}

/** How many years to add to a history year to get the season's start year (null: unclear). */
export function historyOffset(latestMine: number | null, season: number): number | null {
  if (latestMine === null) return null
  if (latestMine === season - 1) return 0
  if (latestMine === season) return -1
  return null
}

/**
 * Stores past seasons from the history. A season the app already has is replaced only when
 * the history's file is bigger (holds more), or when Settings > Seasons sets the mapping.
 */
export async function storeHistory(
  career: Career,
  season: number | null,
  history: SaveHistory | null,
  mode: HistoryYear,
  error?: string,
): Promise<HistoryResult> {
  const none = (note: string): HistoryResult => ({ lines: [], note, mapping: null })
  if (!history) return none(error ?? 'the save reader gave no history')
  if (season === null) return none('the save’s season is not known')
  const offset =
    mode === 'start' ? 0 : mode === 'end' ? -1 : historyOffset(history.latestMine, season)
  if (offset === null)
    return none(
      history.latestMine === null
        ? 'no archived stats for your players'
        : `its latest year (${history.latestMine}) does not line up with this season`,
    )
  const have = new Map((await listStatsFiles(career.id)).map((f) => [f.season, f.size]))
  const lines: HistoryLine[] = []
  for (const y of [...history.years].sort((a, b) => b.year - a.year)) {
    const start = y.year + offset
    const about = history.about[String(y.year)] ?? { players: y.players, mine: 0 }
    const base = { year: y.year, players: about.players, mine: about.mine }
    if (start >= season) {
      lines.push({ ...base, season: null, done: 'this season' })
      continue
    }
    const size = have.get(start)
    if (size !== undefined && mode === 'auto' && y.blob.size <= size) {
      lines.push({ ...base, season: start, done: 'kept' })
      continue
    }
    await uploadSeasonStats(career.id, start, y.blob)
    lines.push({ ...base, season: start, done: 'stored' })
  }
  return { lines, note: null, mapping: offset === 0 ? 'start' : 'end' }
}
