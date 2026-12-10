/**
 * Competitions by season. Around the start of a season the save holds last season's fixtures
 * and the new one's together; each fixture says its season, so they are filed by it.
 */
import { saveSeasonOf } from '../data/seasons'
import type { CompetitionsFile } from './types'

/** The file with only what belongs to `season` (fixtures, their players' rows, squads). */
export function onlySeason(file: CompetitionsFile, season: number | null): CompetitionsFile {
  if (season == null) return file
  const keep = (s: number | null | undefined) => s == null || s === season
  const dates = new Set<string>()
  const byComp = new Map<number, Set<string>>()
  const competitions = file.competitions
    .map((c) => {
      const fixtures = c.fixtures.filter((f) => keep(f.season))
      const set = new Set<string>()
      for (const f of fixtures)
        if (f.date) {
          dates.add(f.date)
          set.add(f.date)
        }
      byComp.set(c.id, set)
      return { ...c, fixtures }
    })
    .filter((c) => c.fixtures.length > 0)
  return {
    ...file,
    season,
    competitions,
    playerMatches: file.playerMatches.filter((m) => byComp.get(m.comp)?.has(m.date)),
    squads: file.squads?.filter((q) => dates.has(q.date)),
  }
}

/** The seasons a file's fixtures belong to (its own season when they say none). */
export function seasonsIn(file: CompetitionsFile): number[] {
  const set = new Set<number>()
  for (const c of file.competitions)
    for (const f of c.fixtures) if (f.season != null) set.add(f.season)
  if (!set.size && file.season != null) set.add(file.season)
  return [...set].sort((a, b) => a - b)
}

/** One file per season its fixtures belong to (injuries go with the newest). */
export function splitBySeason(file: CompetitionsFile): CompetitionsFile[] {
  const seasons = seasonsIn(file)
  if (seasons.length <= 1) return [file]
  const newest = seasons[seasons.length - 1]
  return seasons.map((s) => {
    const part = onlySeason(file, s)
    return s === newest ? part : { ...part, injuries: [] }
  })
}

/**
 * What a save older than the last import adds: its seasons before the last import's season
 * (finished ones, the save's own too when it has ended since).
 */
export function pastSeasonParts(
  file: CompetitionsFile,
  latestGameDate: string | null | undefined,
  startMonth: number,
): CompetitionsFile[] {
  const current = saveSeasonOf(null, latestGameDate, startMonth)
  if (current == null) return []
  return splitBySeason(file).filter((p) => p.season != null && p.season < current)
}
