import type { CompetitionInfo } from '../competitions/types'
import type { LeagueInfo } from '../import/dump'
import { fmNation } from '../import/save'
import type { WorldFile, WorldRow } from './world'

/**
 * A player's level: his league's strength (average reputation of its clubs) where the save
 * keeps the league's table, otherwise his club's own reputation. 0–100 (reputation / 100).
 */
export function levelOf(
  row: WorldRow,
  leagues: Record<string, LeagueInfo> | undefined,
): { level: number; from: 'league' | 'club' } | null {
  const league = row[28] != null ? leagues?.[String(row[28])] : undefined
  if (league?.rep) return { level: Math.round(league.rep / 100), from: 'league' }
  if (row[27]) return { level: Math.round(row[27] / 100), from: 'club' }
  return null
}

/** The strongest league's level, for weighing (the top league counts in full). */
export function topLevel(file: WorldFile): number {
  const reps = Object.values(file.leagues ?? {}).map((l) => l.rep ?? 0)
  return reps.length ? Math.round(Math.max(...reps) / 100) : 100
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
 * Leagues the user set for clubs the save gives none (Settings > Club leagues): their players
 * get that league, and a league the save has no table for gets an entry (named from
 * Settings > FM names and words, level from its clubs' reputation).
 */
export function withClubLeagues(
  file: WorldFile,
  clubLeagues: Record<string, number>,
  competitions: Record<string, CompetitionInfo>,
): WorldFile {
  const set = Object.entries(clubLeagues)
  if (!set.length) return file
  const reps = new Map<number, Map<number, number>>()
  let changed = false
  const rows = file.rows.map((r) => {
    const want = r[23] != null ? clubLeagues[String(r[23])] : undefined
    if (want === undefined || r[28] != null) return r
    changed = true
    if (r[27]) {
      const m = reps.get(want) ?? new Map<number, number>()
      m.set(r[23]!, r[27])
      reps.set(want, m)
    }
    const copy = [...r] as WorldRow
    copy[28] = want
    return copy
  })
  if (!changed) return file
  const leagues = { ...file.leagues }
  for (const [id, clubs] of reps) {
    if (leagues[String(id)]) continue
    const values = [...clubs.values()]
    leagues[String(id)] = {
      name: competitions[String(id)]?.name ?? null,
      clubs: values.length,
      rep: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
    }
  }
  return { ...file, rows, leagues }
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
