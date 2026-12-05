/**
 * Pizza charts: a player's percentile in each figure of a stat profile, against the players
 * who play the profile's positions with enough minutes (optionally only his league), not
 * counting players whose minutes were mostly for a reserve or youth team.
 * Players outside that pool (another position, few minutes) are still measured against it.
 */
import { fitsProfile, type StatProfile } from './profiles'
import { METRICS, metricValue, type PlayerStats } from './stats'
import type { Line } from './benchmarks'

export interface PizzaSettings {
  /** Minutes a player needs to be in the pool he is measured against. */
  minMinutes: number
  /** Who the pool holds: everyone in the world database, or the player's league only. */
  pool: 'all' | 'league'
  /** Slice colour of each stat box (Shooting, Creating…). */
  colors: Record<string, string>
}

export const DEFAULT_PIZZA: PizzaSettings = {
  minMinutes: 450,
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
  pct: number | null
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
  minMinutes: number,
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
      (stats.get(p.id)?.minutes ?? 0) >= minMinutes &&
      !mostlyReserve(stats.get(p.id)) &&
      (league === null || p.league === league),
  )
  const sorted = profile.metrics.map((mt) =>
    pool
      .map((p) => metricValue(stats.get(p.id), mt.key))
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b),
  )
  const parts = new Map<number, PizzaPart[]>()
  for (const id of ids) {
    const s = stats.get(id)
    parts.set(
      id,
      profile.metrics.map((mt, i) => {
        const v = s?.minutes ? metricValue(s, mt.key) : null
        if (v === null || !sorted[i].length) return { value: v, pct: null }
        const pct = pctOf(sorted[i], v)
        return { value: v, pct: Math.round(mt.low ? 100 - pct : pct) }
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

/** Most of his minutes were for a reserve or youth team (reader 32 counts them). */
export function mostlyReserve(s: PlayerStats | undefined): boolean {
  return !!s?.minutes && (s.reserve_minutes ?? 0) > s.minutes / 2
}

/** Average of the known percentiles (0–100), null when none. */
export function pizzaScore(parts: PizzaPart[]): number | null {
  const known = parts.filter((p) => p.pct !== null)
  return known.length ? Math.round(known.reduce((s, p) => s + p.pct!, 0) / known.length) : null
}
