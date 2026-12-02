import type { CompetitionInfo } from '../competitions/types'
import type { LeagueInfo } from '../import/dump'
import { fmNation } from '../import/save'
import type { WorldFile, WorldRow } from './world'

/**
 * A player's level (0–100): his league's level (Settings > Leagues: squad strength, reputation
 * or a mix), or his club's own where the save gives his club no real league.
 */
export function levelOf(
  row: WorldRow,
  leagues: Record<string, LeagueInfo> | undefined,
  clubLevels?: Record<string, number>,
): { level: number; from: 'league' | 'club' } | null {
  const league = row[28] != null ? leagues?.[String(row[28])] : undefined
  if (league && !league.notInSave) {
    if (league.level != null) return { level: league.level, from: 'league' }
    if (league.rep) return { level: Math.round(league.rep / 100), from: 'league' }
  }
  const own = row[23] != null ? clubLevels?.[String(row[23])] : undefined
  if (own != null) return { level: own, from: 'club' }
  if (row[27]) return { level: Math.round(row[27] / 100), from: 'club' }
  return null
}

/** The strongest league's level, for weighing (the top league counts in full). */
export function topLevel(file: WorldFile): number {
  const levels = Object.values(file.leagues ?? {})
    .filter((l) => !l.notInSave)
    .map((l) => l.level ?? (l.rep ?? 0) / 100)
  return levels.length ? Math.round(Math.max(...levels)) : 100
}

export interface LevelSettings {
  /** Share of squad strength in the level, 0–100 (the rest is reputation). */
  strength: number
  /** How many of a club's best first-team players count for its squad strength. */
  best: number
}

export const DEFAULT_LEVEL: LevelSettings = { strength: 100, best: 16 }

/**
 * Levels: each club's squad strength (the average CA of its best first-team players, as
 * 0–100) mixed with its reputation as Settings > Leagues says; a league's level is the average
 * of its clubs'. Stored on the leagues (level, strength) and per club (clubLevels).
 */
export function withLevels(file: WorldFile, settings: LevelSettings): WorldFile {
  const cas = new Map<number, number[]>()
  const reps = new Map<number, number>()
  for (const r of file.rows) {
    if (r[23] == null || (r[31] ?? 0) > 0) continue
    if (r[27]) reps.set(r[23], r[27])
    if (r[9] == null) continue
    const list = cas.get(r[23]) ?? []
    list.push(r[9])
    cas.set(r[23], list)
  }
  const share = Math.max(0, Math.min(100, settings.strength)) / 100
  const best = Math.max(1, settings.best)
  const strengthOf = new Map<number, number>()
  for (const [club, list] of cas) {
    const top = list.sort((a, b) => b - a).slice(0, best)
    strengthOf.set(club, top.reduce((a, b) => a + b, 0) / top.length / 2)
  }
  const mix = (strength: number | undefined, rep: number | undefined) =>
    strength == null
      ? rep != null
        ? rep / 100
        : null
      : rep == null
        ? strength
        : share * strength + (1 - share) * (rep / 100)
  const clubLevels: Record<string, number> = {}
  for (const club of new Set([...strengthOf.keys(), ...reps.keys()])) {
    const v = mix(strengthOf.get(club), reps.get(club))
    if (v != null) clubLevels[String(club)] = Math.round(v)
  }
  // A league: the average of its clubs' strength and of their reputation
  const members = new Map<string, Set<number>>()
  for (const r of file.rows) {
    if (r[28] == null || r[23] == null || (r[31] ?? 0) > 0) continue
    const set = members.get(String(r[28])) ?? new Set<number>()
    set.add(r[23])
    members.set(String(r[28]), set)
  }
  const leagues: Record<string, LeagueInfo> = {}
  for (const [id, l] of Object.entries(file.leagues ?? {})) {
    const clubs = [...(members.get(id) ?? [])]
    const st = clubs.map((c) => strengthOf.get(c)).filter((v): v is number => v != null)
    const strength = st.length ? st.reduce((a, b) => a + b, 0) / st.length : undefined
    const level = mix(strength, l.rep ?? undefined)
    leagues[id] = {
      ...l,
      strength: strength != null ? Math.round(strength) : null,
      level: level != null ? Math.round(level) : null,
    }
  }
  return { ...file, leagues, clubLevels }
}

/**
 * A league's name, led by the country it is based in: "Italy – Serie A". The name is the one
 * set in Settings > FM names (competitions), else the save's, else FM's id ("Italy – #32").
 */
export function leagueName(
  id: number | string,
  info: LeagueInfo | undefined,
  competitions: Record<string, CompetitionInfo>,
): string {
  const named = competitions[String(id)]?.name || info?.name || `#${id}`
  return info?.nation != null ? `${fmNation(info.nation)} – ${named}` : named
}

/**
 * Leagues with the same name are one league: the save can give one league two ids (a table,
 * fixtures or last season's history), and a league set by hand in Settings has no nation.
 * Same name and same nation, or same name where one side has no nation, merge; rows move to
 * the id with most clubs, and that league's entry covers them all.
 */
export function mergeSameLeagues(
  file: WorldFile,
  competitions: Record<string, CompetitionInfo>,
): WorldFile {
  const leagues = file.leagues ?? {}
  const byName = new Map<string, string[]>()
  for (const [id, l] of Object.entries(leagues)) {
    const name = competitions[id]?.name || l.name
    if (!name) continue
    // "France – Ligue 1" and "Ligue 1" (a nation written into the name) are the same name
    // Words in any order, case and punctuation aside ("2. Bundesliga" = "Bundesliga 2")
    const key = name
      .replace(/^[^–-]+\s[–-]\s/, '')
      .toLowerCase()
      .replace(/[^a-z0-9à-ÿ]+/g, ' ')
      .trim()
      .split(/\s+/)
      .sort()
      .join(' ')
    byName.set(key, [...(byName.get(key) ?? []), id])
  }
  const moveTo = new Map<number, number>()
  const merged = { ...leagues }
  for (const sameName of byName.values()) {
    // Split by nation; leagues without one join the nation group (when there is only one)
    const byNation = new Map<number, string[]>()
    const noNation: string[] = []
    for (const id of sameName) {
      const n = leagues[id].nation
      if (n == null) noNation.push(id)
      else byNation.set(n, [...(byNation.get(n) ?? []), id])
    }
    const groups = [...byNation.values()]
    if (groups.length === 1) groups[0].push(...noNation)
    else if (groups.length === 0) groups.push(noNation)
    for (const ids of groups) {
      if (ids.length < 2) continue
      const [main, ...rest] = [...ids].sort(
        (a, b) =>
          Number(leagues[b].nation != null) - Number(leagues[a].nation != null) ||
          leagues[b].clubs - leagues[a].clubs,
      )
      const all = ids.map((id) => leagues[id])
      const clubs = all.reduce((n, l) => n + l.clubs, 0)
      const reps = all.filter((l) => l.rep != null)
      const weight = reps.reduce((n, l) => n + l.clubs, 0)
      merged[main] = {
        ...leagues[main],
        clubs,
        rep: weight
          ? Math.round(reps.reduce((n, l) => n + l.rep! * l.clubs, 0) / weight)
          : leagues[main].rep,
      }
      for (const id of rest) {
        moveTo.set(Number(id), Number(main))
        delete merged[id]
      }
    }
  }
  if (!moveTo.size) return file
  const rows = file.rows.map((r) => {
    const to = r[28] != null ? moveTo.get(r[28]) : undefined
    if (to === undefined) return r
    const copy = [...r] as WorldRow
    copy[28] = to
    return copy
  })
  return { ...file, rows, leagues: merged }
}
