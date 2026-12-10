/**
 * Past seasons' stats from the save's own player history (FM keeps each finished season).
 * The save reader gives a year per archived season without saying whether it is the year the
 * season starts or ends. FM27 keeps the start year (Brescianini's 2026/27 in FM is the save's
 * year 2026), so that is the default; Settings > Seasons can say otherwise, and "auto" lines
 * the year holding most of the user's players up with the season just finished.
 */
import type { Career } from '../data/db'
import type { SaveHistory } from '../import/readSave'
import { isCurrentStats } from './stats'
import { deleteSeasonStats, listStatsFiles, loadSeasonStats, uploadSeasonStats } from './storage'

export type HistoryYear = 'auto' | 'start' | 'end'

interface HistoryLine {
  /** The year as the save keeps it. */
  year: number
  /** The season it was stored as (start year); null when not stored as a past season. */
  season: number | null
  players: number
  mine: number
  /** Players with appearances but no minutes in the save (archived lines of some leagues). */
  noMinutes: number
  /** What happened to it. */
  done: 'stored' | 'kept' | 'this season'
}

interface HistoryResult {
  lines: HistoryLine[]
  /** How the years were read: "start", "end" (or why none were stored). */
  note: string | null
  mapping: 'start' | 'end' | null
  /** Seasons removed: before the career and not in the history (stored under a wrong year). */
  removed?: number[]
}

/**
 * How many years to add to a history year to get the season's start year (null: unclear):
 * the year holding most of the user's players is the season just finished. (A single player
 * of theirs can already have a line for the new season.)
 */
export function historyOffset(
  about: Record<string, { mine: number }>,
  season: number,
): number | null {
  const best = Object.entries(about).sort(([, a], [, b]) => b.mine - a.mine)[0]
  if (!best || !best[1].mine) return null
  const year = Number(best[0])
  if (year === season - 1) return 0
  if (year === season) return -1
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
  /** The career's first season (start year): older seasons can only come from the history. */
  firstSeason: number | null = null,
): Promise<HistoryResult> {
  const none = (note: string): HistoryResult => ({ lines: [], note, mapping: null })
  if (!history) return none(error ?? 'the save reader gave no history')
  if (season === null) return none('the save’s season is not known')
  const offset = mode === 'start' ? 0 : mode === 'end' ? -1 : historyOffset(history.about, season)
  if (offset === null)
    return none(
      history.latestMine === null
        ? 'no archived stats for your players'
        : 'its years do not line up with this season: pick the year in Settings > Seasons',
    )
  const have = new Map((await listStatsFiles(career.id)).map((f) => [f.season, f.size]))
  const lines: HistoryLine[] = []
  // Years the reader skipped (the app holds them in the current format) count as kept
  const skipped = (history.skipped ?? []).map((year) => ({ year, blob: null, players: 0 }))
  const all: { year: number; blob: Blob | null; players: number }[] = [...history.years, ...skipped]
  for (const y of all.sort((a, b) => b.year - a.year)) {
    const start = y.year + offset
    const about = history.about[String(y.year)] ?? { players: y.players, mine: 0 }
    const base = {
      year: y.year,
      players: about.players,
      mine: about.mine,
      noMinutes: about.noMinutes ?? 0,
    }
    if (start >= season) {
      lines.push({ ...base, season: null, done: 'this season' })
      continue
    }
    const size = have.get(start)
    if (!y.blob) {
      lines.push({ ...base, season: size === undefined ? null : start, done: 'kept' })
      continue
    }
    // A stored copy in an older format (before STATS_FORMAT: no league lines or clubs) is
    // replaced by the history's
    if (
      size !== undefined &&
      mode === 'auto' &&
      y.blob.size <= size &&
      (await storedIsCurrent(career.id, start))
    ) {
      lines.push({ ...base, season: start, done: 'kept' })
      continue
    }
    await uploadSeasonStats(career.id, start, y.blob)
    lines.push({ ...base, season: start, done: 'stored' })
  }
  // Seasons before the career that this reading did not give: stored earlier under a wrong
  // year, so they go
  const given = new Set(lines.map((l) => l.season))
  const stale = [...have.keys()].filter(
    (s) => firstSeason !== null && s < firstSeason && !given.has(s),
  )
  if (stale.length) await deleteSeasonStats(career.id, stale)
  return { lines, note: null, mapping: offset === 0 ? 'start' : 'end', removed: stale }
}

/**
 * History years the reader need not read again (the import is faster): each one's season is
 * stored in the current format whether the years are start or end years (both the year's
 * season and the one before it). Only with the years read automatically: a set mapping
 * always stores. Recent seasons only: the reader reads the last few years.
 */
export async function historySkipYears(careerId: string, mode: HistoryYear): Promise<number[]> {
  if (mode !== 'auto') return []
  try {
    const seasons = (await listStatsFiles(careerId))
      .map((f) => f.season)
      .sort((a, b) => b - a)
      .slice(0, 5)
    const current = new Set<number>()
    for (const s of seasons) if (await storedIsCurrent(careerId, s, false)) current.add(s)
    return [...current].filter((y) => current.has(y - 1)).sort((a, b) => a - b)
  } catch {
    return []
  }
}

async function storedIsCurrent(
  careerId: string,
  season: number,
  /** What an unreadable copy counts as. */
  unreadable = true,
): Promise<boolean> {
  try {
    return isCurrentStats(await loadSeasonStats(careerId, season))
  } catch {
    return unreadable
  }
}

/**
 * A finished season's stats from a save older than the last import (its own season's stats):
 * stored when the app has none for the season, or only a copy in an older format. A current
 * copy stays.
 */
export async function storeOlderSeasonStats(
  careerId: string,
  season: number,
  blob: Blob,
): Promise<'stored' | 'kept'> {
  if ((await listStatsFiles(careerId)).some((f) => f.season === season))
    if (await storedIsCurrent(careerId, season)) return 'kept'
  await uploadSeasonStats(careerId, season, blob)
  return 'stored'
}
