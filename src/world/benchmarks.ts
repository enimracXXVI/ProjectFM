/**
 * Benchmarks: what "average" (50th percentile) and "elite" (80th) look like for each figure,
 * by position group. Two sources, one switch for the whole app (Settings > Benchmarks):
 * - pdf: MustermannFM's free guide (fixed numbers, editable);
 * - world: worked out the same way from the user's own save: every stored season, players with
 *   enough minutes in that season's top leagues (by level, stored with the season at import),
 *   grouped by the positions they are rated 20 (or the rating set) in.
 */
import { PDF_BENCHMARKS } from './benchmarkPdf'
import { DEFAULT_REGULAR_PCT, mostlyReserve, regulars } from './regulars'
import { METRICS, metricValue, statsIndex, type PlayerStats, type SeasonStatsFile } from './stats'
import type { StatProfile } from './profiles'
import { WORLD_POSITIONS, type WorldRow } from './world'

export interface BenchmarkGroup {
  id: string
  name: string
  /** Position codes (WORLD_POSITIONS: GK, DC, DL, WBL, DM, MC, ML, AMC, AML, ST…). */
  positions: string[]
}

export interface BenchmarkSettings {
  source: 'pdf' | 'world'
  /**
   * Who performances are compared with: the top leagues, or the leagues closest in level to
   * yours (lower-league saves). "level" always uses lines worked out from the save.
   */
  scope: 'top' | 'level'
  /** World: how many leagues (by level) count as the top leagues of a season. */
  topLeagues: number
  /** World: position rating (1–20) that puts a player in a group. */
  rating: number
  groups: BenchmarkGroup[]
  /** PDF: by group, by figure: [average, elite]. */
  pdf: Record<string, Record<string, [number, number]>>
}

export const DEFAULT_BENCHMARK_GROUPS: BenchmarkGroup[] = [
  { id: 'gk', name: 'Goalkeepers', positions: ['GK'] },
  { id: 'cb', name: 'Central defenders', positions: ['DC'] },
  { id: 'wd', name: 'Wide defenders', positions: ['DL', 'DR', 'WBL', 'WBR'] },
  { id: 'dm', name: 'Defensive midfielders', positions: ['DM'] },
  { id: 'cm', name: 'Central midfielders', positions: ['MC'] },
  { id: 'am', name: 'Attacking midfielders', positions: ['AMC'] },
  { id: 'w', name: 'Wingers', positions: ['ML', 'MR', 'AML', 'AMR'] },
  { id: 'st', name: 'Strikers', positions: ['ST'] },
]

export const DEFAULT_BENCHMARKS: BenchmarkSettings = {
  source: 'pdf',
  scope: 'top',
  topLeagues: 8,
  rating: 20,
  groups: DEFAULT_BENCHMARK_GROUPS,
  pdf: PDF_BENCHMARKS,
}

/** The two sources by name: MustermannFM's guide, and the lines worked out from the save. */
export const SOURCE_NAMES: Record<BenchmarkSettings['source'], string> = {
  pdf: 'Mustermann',
  world: 'ProjectFM',
}

/** Average and elite for a figure, the right way round for "lower is better". */
export interface Line {
  avg: number
  elite: number
}

/** A profile figure's target: above average or elite (none: shown only). */
export type Target = 'avg' | 'elite'

/** "D (C)" → "DC", "WB (L)" → "WBL", "ST (C)" → "ST": the profile's positions as codes. */
export function positionCode(p: string): string {
  const m = p.match(/^([A-Z]+)\s*\(([LRC]+)\)$/)
  if (!m) return p.trim()
  if (m[1] === 'ST') return 'ST'
  return m[1] + m[2]
}

/** The group a profile is measured against: the one set, else the one most of its positions are in. */
export function profileGroup(
  profile: StatProfile,
  groups: BenchmarkGroup[],
): BenchmarkGroup | null {
  if (profile.group) return groups.find((g) => g.id === profile.group) ?? null
  const codes = profile.positions.map(positionCode)
  let best: BenchmarkGroup | null = null
  let most = 0
  for (const g of groups) {
    const n = codes.filter((c) => g.positions.includes(c)).length
    if (n > most) [best, most] = [g, n]
  }
  return best
}

/** Value at a percentile (0–100) of a sorted list, between neighbours (as Excel's PERCENTILE). */
export function quantile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null
  const at = ((sorted.length - 1) * p) / 100
  const lo = Math.floor(at)
  const hi = Math.ceil(at)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo)
}

/** Worked out from the save: by group, by figure: the 20th, 50th and 80th percentile. */
export interface WorldBenchmarks {
  lines: Record<string, Record<string, { p20: number; p50: number; p80: number }>>
  /** Player-seasons in each group. */
  samples: Record<string, number>
  /** Seasons used, and those left out (no league data: imported before reader 47, or no top leagues). */
  seasons: number[]
  skipped: { season: number; why: string }[]
}

/** Two players' stats added together (the average rating weighted by rated appearances). */
function add(a: PlayerStats, b: PlayerStats): PlayerStats {
  const out: PlayerStats = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + v
  const ra = a.rated_appearances ?? 0
  const rb = b.rated_appearances ?? 0
  out.average_rating =
    ra + rb ? ((a.average_rating ?? 0) * ra + (b.average_rating ?? 0) * rb) / (ra + rb) : 0
  return out
}

/** Each player's stats in a season's top leagues only (league games), by Unique ID. */
export function topLeagueStats(file: SeasonStatsFile, top: number[]): Map<number, PlayerStats> {
  const want = new Set(top)
  const out = new Map<number, PlayerStats>()
  const league = statsIndex(file, 'league')
  for (const [uid, lid] of Object.entries(file.league ?? {})) {
    if (!want.has(lid)) continue
    const s = league.get(Number(uid))
    if (s) out.set(Number(uid), s)
  }
  for (const r of file.split ?? []) {
    if (!want.has(r[1])) continue
    const s: PlayerStats = {}
    file.fields.forEach((f, i) => (s[f] = r[i + 2]))
    const had = out.get(r[0])
    out.set(r[0], had ? add(had, s) : s)
  }
  return out
}

/** The groups a player is in: every group with a position he is rated `rating` or more in. */
export function groupsOf(row: WorldRow, groups: BenchmarkGroup[], rating: number): string[] {
  const ratings = row[24]
  if (!ratings) return []
  return groups
    .filter((g) =>
      g.positions.some((p) => {
        const i = WORLD_POSITIONS.indexOf(p)
        return i >= 0 && (ratings[i] ?? 0) >= rating
      }),
    )
    .map((g) => g.id)
}

/** The world source: pooled over every season given (each with its top leagues). */
export function worldBenchmarks(
  seasons: { season: number; file: SeasonStatsFile; top: number[] | undefined }[],
  rows: WorldRow[],
  settings: BenchmarkSettings,
  /** Who counts: the regulars of each season's top leagues (regulars.ts). */
  regularPct: number = DEFAULT_REGULAR_PCT,
): WorldBenchmarks {
  const groupOf = new Map<number, string[]>()
  for (const r of rows) {
    const g = groupsOf(r, settings.groups, settings.rating)
    if (g.length) groupOf.set(r[0], g)
  }
  // Values by group and figure, pooled over the seasons. A figure that is 0 for every player
  // in a season was not kept for it (finished seasons keep no pressures): left out there
  const values = new Map<string, Map<string, number[]>>()
  const counts: Record<string, number> = {}
  const used: number[] = []
  const skipped: WorldBenchmarks['skipped'] = []
  for (const { season, file, top } of seasons) {
    if (!file.league) {
      skipped.push({ season, why: 'stored before the app read leagues: import a save again' })
      continue
    }
    if (!top?.length) {
      skipped.push({ season, why: 'no top leagues stored for it (Settings › Benchmarks)' })
      continue
    }
    const list: { groups: string[]; s: PlayerStats }[] = []
    const inTop = topLeagueStats(file, top)
    const reg = regulars(inTop, regularPct, file)
    for (const [uid, s] of inTop) {
      if (!reg.isRegular(uid) || mostlyReserve(s)) continue
      const groups = groupOf.get(uid)
      if (groups) list.push({ groups, s })
    }
    if (!list.length) {
      skipped.push({
        season,
        why: 'no regulars in its top leagues yet',
      })
      continue
    }
    used.push(season)
    for (const { groups } of list) for (const g of groups) counts[g] = (counts[g] ?? 0) + 1
    for (const m of METRICS) {
      const vals = list.map(({ s }) => metricValue(s, m.key))
      if (vals.every((v) => !v)) continue
      list.forEach(({ groups }, i) => {
        const v = vals[i]
        if (v === null || !Number.isFinite(v)) return
        for (const g of groups) {
          const byKey = values.get(g) ?? new Map<string, number[]>()
          values.set(g, byKey)
          const arr = byKey.get(m.key) ?? []
          byKey.set(m.key, arr)
          arr.push(v)
        }
      })
    }
  }
  const lines: WorldBenchmarks['lines'] = {}
  for (const g of settings.groups) {
    counts[g.id] = counts[g.id] ?? 0
    const byKey: WorldBenchmarks['lines'][string] = {}
    for (const [key, arr] of values.get(g.id) ?? []) {
      const sorted = arr.sort((a, b) => a - b)
      byKey[key] = {
        p20: quantile(sorted, 20)!,
        p50: quantile(sorted, 50)!,
        p80: quantile(sorted, 80)!,
      }
    }
    lines[g.id] = byKey
  }
  return { lines, samples: counts, seasons: used, skipped }
}

/** Average and elite of a figure for a group from the source picked; null when not known. */
export function lineFor(
  settings: BenchmarkSettings,
  world: WorldBenchmarks | null,
  group: string | null | undefined,
  key: string,
  low: boolean,
): Line | null {
  if (!group) return null
  if (settings.source === 'pdf') {
    const v = settings.pdf[group]?.[key]
    return v ? { avg: v[0], elite: v[1] } : null
  }
  const v = world?.lines[group]?.[key]
  if (!v) return null
  return { avg: v.p50, elite: low ? v.p20 : v.p80 }
}

/** How far a value is beyond a line, in % of the line (negative: short of it); null for a 0 line. */
export function beyond(value: number, line: number, low: boolean): number | null {
  if (!line) return null
  return Math.round(((low ? line - value : value - line) / Math.abs(line)) * 100)
}

/** Does a value reach the target's line? */
export function meets(value: number | null, line: Line | null, target: Target, low: boolean) {
  if (value === null || !line) return false
  const bar = target === 'elite' ? line.elite : line.avg
  return low ? value <= bar : value >= bar
}

/** A season's top leagues: the strongest leagues by level (leagues the save gives none aside). */
export function topLeagueIds(
  leagues: Record<string, { level?: number | null; notInSave?: boolean }> | undefined,
  count: number,
): number[] {
  return Object.entries(leagues ?? {})
    .filter(([, l]) => !l.notInSave && l.level != null)
    .sort(([, a], [, b]) => b.level! - a.level!)
    .slice(0, Math.max(0, count))
    .map(([id]) => Number(id))
}

/**
 * The `count` leagues closest in level to `mine` (yours first, then the nearest, stronger
 * first on a tie). Empty when your league has no level.
 */
export function nearLevelIds(
  leagues: Record<string, { level?: number | null; notInSave?: boolean }> | undefined,
  mine: number | null,
  count: number,
): number[] {
  const own = mine === null ? undefined : leagues?.[String(mine)]
  if (!own || own.level == null) return []
  const at = own.level
  return Object.entries(leagues ?? {})
    .filter(([, l]) => !l.notInSave && l.level != null)
    .sort(
      ([a, x], [b, y]) =>
        Number(b === String(mine)) - Number(a === String(mine)) ||
        Math.abs(x.level! - at) - Math.abs(y.level! - at) ||
        y.level! - x.level!,
    )
    .slice(0, Math.max(1, count))
    .map(([id]) => Number(id))
}

/** Your club's league now (FM database id): from a player of your club in the world file. */
export function myLeagueId(rows: WorldRow[], myClub: string | null | undefined): number | null {
  if (!myClub) return null
  const counts = new Map<number, number>()
  for (const r of rows)
    if (r[5] === myClub && r[28] != null && (r[31] ?? 0) === 0)
      counts.set(r[28], (counts.get(r[28]) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

/** Each figure's line for a profile, in its order (null where the source has none). */
export function profileLines(
  profile: StatProfile,
  groups: BenchmarkGroup[],
  line: (group: string | null | undefined, key: string, low: boolean) => Line | null,
): (Line | null)[] {
  const g = profileGroup(profile, groups)?.id
  return profile.metrics.map((m) => line(g, m.key, !!m.low))
}

/** A value against its figure's target line (elite when no target): how far beyond, in %. */
export function versus(
  value: number | null,
  line: Line | null,
  target: Target | undefined,
  low: boolean,
): { pct: number; against: Target } | null {
  if (value === null || !line) return null
  const against = target ?? 'elite'
  const pct = beyond(value, against === 'elite' ? line.elite : line.avg, low)
  return pct === null ? null : { pct, against }
}
