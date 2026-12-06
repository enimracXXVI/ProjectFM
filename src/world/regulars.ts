/**
 * Who is compared with whom, the same everywhere (pizzas, profile scores, World ranking, Compare,
 * Better than, the ProjectFM lines). One setting: the share of his league's minutes a player
 * needs to be a regular.
 *
 * - Regulars set the scale: percentiles are worked out against them only.
 * - Everyone with 3 full games or more gets a score. His own figures count in proportion to his
 *   minutes, in full from the regular minutes and the same share of a full 38-game season
 *   (50%: 1,710), the rest being the regulars' average. So a few lucky (or unlucky) games, or
 *   a league that has only just started, do not put him at the top (or bottom).
 *
 * A league's progress is the most minutes anyone has played in it (in the season and
 * competitions shown): every league has its own calendar (MLS, Brazil, Scandinavia...).
 */
import type { PlayerStats, SeasonStatsFile } from './stats'

/** Most of his minutes were for a reserve or youth team (reader 32 counts them). */
export function mostlyReserve(s: PlayerStats | undefined): boolean {
  return !!s?.minutes && (s.reserve_minutes ?? 0) > s.minutes / 2
}

/** Fewer minutes than this (3 full games): never scored, never a regular. */
export const FLOOR_MINUTES = 270
export const DEFAULT_REGULAR_PCT = 50
/** A full season: 38 games of 90 minutes. */
export const SEASON_MINUTES = 38 * 90

export interface Regulars {
  /** The share of his league's minutes that makes a regular (the setting), 0–100. */
  pct: number
  /** Minutes he needs to be a regular. */
  need(uid: number): number
  /** A regular: he sets the scale for the others (in the leagues compared with, when set). */
  isRegular(uid: number): boolean
  /** Minutes for his figures to count in full: the regular minutes, and the same share of a full season. */
  full(uid: number): number
  /** Enough minutes for a score (3 full games). */
  scored(uid: number): boolean
  /** How much his own figures count (0–1): full from the minutes in `full`. */
  trust(uid: number): number
  /** His league for this (FM database id), null when not known. */
  leagueOf(uid: number): number | null
}

/**
 * Regulars for a season's stats. `file` gives each player's league in that season; players
 * not in it (several leagues, older imports) use `fallbackLeague` (his league now).
 */
export function regulars(
  stats: Map<number, PlayerStats>,
  pct: number,
  file?: SeasonStatsFile | null,
  fallbackLeague?: (uid: number) => number | null | undefined,
  /** Only players of these leagues set the scale (compared with your league's level); all when null. */
  within?: ReadonlySet<number> | null,
): Regulars {
  const leagueOf = (uid: number): number | null =>
    file?.league?.[String(uid)] ?? fallbackLeague?.(uid) ?? null
  const busiest = new Map<number | null, number>()
  for (const [uid, s] of stats) {
    const l = leagueOf(uid)
    const m = s.minutes ?? 0
    if (m > (busiest.get(l) ?? 0)) busiest.set(l, m)
  }
  const share = Math.min(100, Math.max(0, pct)) / 100
  const need = (uid: number) =>
    Math.max(FLOOR_MINUTES, Math.round((busiest.get(leagueOf(uid)) ?? 0) * share))
  const minutes = (uid: number) => stats.get(uid)?.minutes ?? 0
  const full = (uid: number) => Math.max(need(uid), Math.round(SEASON_MINUTES * share))
  return {
    full,
    pct,
    need,
    isRegular: (uid) => {
      if (minutes(uid) < need(uid)) return false
      if (!within) return true
      const l = leagueOf(uid)
      return l !== null && within.has(l)
    },
    scored: (uid) => minutes(uid) >= FLOOR_MINUTES,
    trust: (uid) => Math.min(1, minutes(uid) / full(uid)),
    leagueOf,
  }
}

/** His figure as it counts: his own, blended with the regulars' average by how much he played. */
export const counted = (value: number, trust: number, average: number | null) =>
  average === null || trust >= 1 ? value : trust * value + (1 - trust) * average

/** "1,710 minutes needed in his league so far" style text for a player. */
export function needText(r: Regulars, uid: number, minutes: number | undefined): string {
  const need = r.need(uid)
  const m = minutes ?? 0
  if (m < FLOOR_MINUTES) return `Fewer than ${FLOOR_MINUTES} minutes: not compared yet.`
  const t = Math.round(r.trust(uid) * 100)
  const counts =
    t < 100
      ? `his own figures count ${t}% (in full from ${r.full(uid).toLocaleString()} minutes), the rest is the regulars' average`
      : 'his own figures count in full'
  return m >= need
    ? `A regular (${need.toLocaleString()} minutes needed, ${r.pct}% of his league's busiest player): ${counts}.`
    : `${m.toLocaleString()} minutes, ${need.toLocaleString()} make a regular (${r.pct}% of his league's busiest player): ${counts}.`
}
