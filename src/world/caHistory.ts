/**
 * Every player's CA, kept per season: each save import replaces the season's copy, so a
 * finished season holds the CA of its last import. Comparing two seasons gives the CA swings
 * (Development for your squad, World for everyone). The save keeps no past CA, so the history
 * starts with the first import that stores it.
 */
import { fresh } from '../lib/fresh'
import { supabase } from '../lib/supabase'
import { gunzipText, gzipJson } from '../lib/gzip'
import { careerFolder, WORLD_BUCKET } from '../lib/storage'
import { loadLastImport } from './storage'

export interface CaHistory {
  version: 1
  /** Season (start year) → FM unique id → CA */
  seasons: Record<string, Record<string, number>>
  /** Season → in-game date of the import its CA comes from */
  at: Record<string, string | null>
  /** Season → CA at its first import (kept, for "since the start of the season") */
  first?: Record<string, Record<string, number>>
  firstAt?: Record<string, string | null>
  /** In-game date of each import → the highest player ID in its World (newer players, the
   * newgens the game made since, have higher IDs) */
  marks?: Record<string, number>
}

const BUCKET = WORLD_BUCKET
export const CA_HISTORY_NAME = 'ca-history.json.gz'

const path = async (careerId: string) => `${await careerFolder(careerId)}/${CA_HISTORY_NAME}`

const empty = (): CaHistory => ({
  version: 1,
  seasons: {},
  at: {},
  first: {},
  firstAt: {},
  marks: {},
})

/** The career's CA history (empty when none stored yet). */
export async function loadCaHistory(careerId: string): Promise<CaHistory> {
  const p = await path(careerId)
  const dir = p.slice(0, p.lastIndexOf('/'))
  const { data: list, error: e1 } = await supabase.storage.from(BUCKET).list(dir)
  if (e1) throw new Error(e1.message)
  if (!list?.some((f) => f.name === CA_HISTORY_NAME)) return empty()
  const { data: blob, error } = await supabase.storage.from(BUCKET).download(p, ...fresh())
  if (error || !blob) throw new Error(error?.message ?? 'Download failed')
  const parsed = JSON.parse(await gunzipText(blob)) as Partial<CaHistory>
  return {
    version: 1,
    seasons: parsed.seasons ?? {},
    at: parsed.at ?? {},
    first: parsed.first ?? {},
    firstAt: parsed.firstAt ?? {},
    marks: parsed.marks ?? {},
  }
}

/** Stores this season's CA (replacing the season's earlier copy). */
export async function saveCaSeason(
  careerId: string,
  season: number,
  ca: Record<string, number>,
  gameDate: string | null,
): Promise<void> {
  const history = await loadCaHistory(careerId)
  const key = String(season)
  // The season's first import stays as its start (an older file without it: from now)
  history.first ??= {}
  history.firstAt ??= {}
  if (!history.first[key]) {
    history.first[key] = history.seasons[key] ?? ca
    history.firstAt[key] = history.seasons[key] ? (history.at[key] ?? null) : gameDate
  }
  history.seasons[key] = ca
  history.at[key] = gameDate
  if (gameDate) {
    history.marks ??= {}
    history.marks[gameDate] = maxId(ca)
  }
  const blob = await gzipJson(history)
  const { error } = await supabase.storage.from(BUCKET).upload(await path(careerId), blob, {
    upsert: true,
    contentType: 'application/gzip',
    cacheControl: '0',
  })
  if (error) throw new Error(error.message)
}

/** Unique id → CA from world rows (id first, CA at 9). */
const maxId = (ca: Record<string, number>) =>
  Object.keys(ca).reduce((m, id) => Math.max(m, Number(id) || 0), 0)

/**
 * Imports to count new players from, newest first: in-game date and the highest player ID then.
 * Each import stores its own; earlier ones come from the CA kept per season (each season's
 * first import and its latest).
 */
export function importMarks(history: CaHistory | undefined): { date: string; maxId: number }[] {
  if (!history) return []
  const out = new Map<string, number>()
  const add = (date: string | null | undefined, ca: Record<string, number> | undefined) => {
    if (date && ca && !out.has(date)) out.set(date, maxId(ca))
  }
  for (const [date, id] of Object.entries(history.marks ?? {})) out.set(date, id)
  for (const [k, ca] of Object.entries(history.seasons)) add(history.at[k], ca)
  for (const [k, ca] of Object.entries(history.first ?? {})) add(history.firstAt?.[k], ca)
  return [...out.entries()]
    .map(([date, maxId]) => ({ date, maxId }))
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function caOfRows(rows: readonly (readonly unknown[])[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) if (typeof r[9] === 'number' && r[9] > 0) out[String(r[0])] = r[9]
  return out
}

interface CaBase {
  /** The season compared with (start year). */
  season: number
  /** True: the start of `season` (its first import); false: its end (its last import). */
  start: boolean
  /** In-game date its CA is from. */
  at: string | null
  ca: Map<number, number>
}

/** What CA can be compared with: the start of this season, then the end of earlier ones. */
interface CaChoice {
  value: string
  season: number
  start: boolean
}

/** The choices, newest first: "start" (this season's first import), then "2026", "2025"... */
export function caChoices(history: CaHistory | undefined, now: number | null): CaChoice[] {
  if (!history || now === null) return []
  const out: CaChoice[] = []
  if (history.first?.[String(now)]) out.push({ value: 'start', season: now, start: true })
  for (const s of Object.keys(history.seasons)
    .map(Number)
    .filter((y) => y < now)
    .sort((a, b) => b - a))
    out.push({ value: String(s), season: s, start: false })
  return out
}

/**
 * The CA compared with: `pick` when it is a choice, else the end of last season when stored,
 * else the start of this one.
 */
export function caBase(
  history: CaHistory | undefined,
  now: number | null,
  pick?: string | null,
): CaBase | null {
  const choices = caChoices(history, now)
  if (!history || !choices.length) return null
  const c = choices.find((x) => x.value === pick) ?? choices.find((x) => !x.start) ?? choices[0]
  const key = String(c.season)
  const src = c.start ? history.first?.[key] : history.seasons[key]
  const ca = new Map<number, number>()
  for (const [id, v] of Object.entries(src ?? {})) ca.set(Number(id), v)
  return {
    season: c.season,
    start: c.start,
    at: (c.start ? history.firstAt?.[key] : history.at[key]) ?? null,
    ca,
  }
}

/** "the start of 2027/28" / "the end of 2026/27" */
export const caBaseText = (b: { season: number; start: boolean }, text: (y: number) => string) =>
  `the ${b.start ? 'start' : 'end'} of ${text(b.season)}`

/** The latest season stored (the season of the newest import). */
export function latestSeason(history: CaHistory | undefined): number | null {
  const keys = Object.keys(history?.seasons ?? {}).map(Number)
  return keys.length ? Math.max(...keys) : null
}

/**
 * In-game date of the career's most recent full import: its own record (last-import.json),
 * and the CA history's dates for imports made before that record existed; the later wins.
 */
export async function latestGameDate(careerId: string): Promise<string | null> {
  const own = await loadLastImport(careerId)
  const dates = Object.values((await loadCaHistory(careerId)).at).filter((d): d is string => !!d)
  if (own) dates.push(own)
  return dates.length ? dates.sort().at(-1)! : null
}
