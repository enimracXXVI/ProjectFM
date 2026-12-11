/**
 * Pizza charts: a player's percentile in each figure of a stat profile, against the regulars
 * who play the profile's positions (optionally only his league; see regulars.ts), not counting
 * players whose minutes were mostly for a reserve or youth team. Players outside that pool
 * (another position, fewer minutes) are measured against it too.
 */
import { fitsProfile, type StatProfile } from './profiles'
import { METRICS, metricValue, type PlayerStats } from './stats'
import type { Line } from './benchmarks'
import { DEFAULT_REGULAR_PCT, counted, mostlyReserve, type Regulars } from './regulars'

export interface PizzaSettings {
  /** Share of his league's minutes (0–100) that makes a player a regular: see regulars.ts. */
  regularPct: number
  /** Who the pool holds: everyone in the world database, or the player's league only. */
  pool: 'all' | 'league'
  /** Slice colour of each stat box (Shooting, Creating…). */
  colors: Record<string, string>
}

export const DEFAULT_PIZZA: PizzaSettings = {
  regularPct: DEFAULT_REGULAR_PCT,
  pool: 'all',
  colors: {
    General: '#94a3b8',
    Shooting: '#ef4444',
    Creating: '#f59e0b',
    Passing: '#3b82f6',
    'Ball carrying': '#a855f7',
    Defending: '#22c55e',
    Aerial: '#14b8a6',
    Physical: '#ec4899',
    Discipline: '#eab308',
    Goalkeeping: '#06b6d4',
  },
}

export interface PoolPlayer {
  id: number
  positions: string | null
  league?: number | null
  /** At a women's club: compared only with players at women's clubs (and men with men). */
  women?: boolean
}

export interface PizzaSlice {
  key: string
  label: string
  group: string
  low: boolean
}

export interface PizzaPart {
  value: number | null
  /** Percentile of his own figure: where the slice draws him (the same scale as the lines). */
  pct: number | null
  /**
   * Percentile of his figure as it counts for the score (blended with the regulars' average
   * by minutes); pct when he played enough.
   */
  scorePct?: number | null
}

/** Name and box of each figure of the profile, in order. */
export function pizzaSlices(profile: StatProfile): PizzaSlice[] {
  return profile.metrics.map((m) => {
    const info = METRICS.find((x) => x.key === m.key)
    return {
      key: m.key,
      label: (info?.label ?? m.key).replace(/ per 90$/, ''),
      group: info?.group ?? 'General',
      low: !!m.low,
    }
  })
}

/** Share of a sorted list below a value (ties count half), 0–100. */
function pctOf(sorted: number[], v: number): number {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sorted[mid] < v) lo = mid + 1
    else hi = mid
  }
  let end = lo
  while (end < sorted.length && sorted[end] === v) end++
  return sorted.length ? ((lo + (end - lo) / 2) / sorted.length) * 100 : 50
}

/**
 * Each player's value and percentile in every figure of the profile. `league`: only players of
 * this league are in the pool (null: everyone). Players without minutes get null parts.
 */
export function pizzaParts(
  profile: StatProfile,
  ids: number[],
  players: PoolPlayer[],
  stats: Map<number, PlayerStats>,
  reg: Regulars,
  league: number | null = null,
  /** Benchmark lines of each figure: placed on the slices as percentiles of the same pool. */
  lines: (Line | null)[] = [],
): { parts: Map<number, PizzaPart[]>; poolSize: number; marks: (PizzaMark | null)[] } {
  const first = players.find((p) => p.id === ids[0])
  const women = !!first?.women
  const pool = players.filter(
    (p) =>
      !!p.women === women &&
      fitsProfile(profile, p.positions) &&
      reg.isRegular(p.id) &&
      !mostlyReserve(stats.get(p.id)) &&
      (league === null || p.league === league),
  )
  const sorted = profile.metrics.map((mt) =>
    pool
      .map((p) => metricValue(stats.get(p.id), mt.key))
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b),
  )
  const average = sorted.map((xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null))
  const parts = new Map<number, PizzaPart[]>()
  for (const id of ids) {
    const s = stats.get(id)
    const trust = reg.trust(id)
    parts.set(
      id,
      profile.metrics.map((mt, i) => {
        const v = s?.minutes ? metricValue(s, mt.key) : null
        if (v === null || !sorted[i].length || !reg.scored(id)) return { value: v, pct: null }
        const side = (x: number) => Math.round(mt.low ? 100 - x : x)
        return {
          value: v,
          pct: side(pctOf(sorted[i], v)),
          scorePct: side(pctOf(sorted[i], counted(v, trust, average[i]))),
        }
      }),
    )
  }
  const marks = profile.metrics.map((mt, i) => {
    const l = lines[i]
    if (!l || !sorted[i].length) return null
    const at = (v: number) => {
      const pct = pctOf(sorted[i], v)
      return Math.round(mt.low ? 100 - pct : pct)
    }
    return { avg: at(l.avg), elite: at(l.elite) }
  })
  return { parts, poolSize: pool.length, marks }
}

/** Where a figure's average and elite lines fall on its slice (percentiles of the pool). */
export interface PizzaMark {
  avg: number
  elite: number
}

export { mostlyReserve }

/** Average of the known percentiles (0–100), null when none. */
export function pizzaScore(parts: PizzaPart[]): number | null {
  const known = parts.map((p) => p.scorePct ?? p.pct).filter((x): x is number => x !== null)
  return known.length ? Math.round(known.reduce((s, x) => s + x, 0) / known.length) : null
}
