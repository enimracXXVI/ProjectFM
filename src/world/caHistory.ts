/**
 * Every player's CA, kept per season: each save import replaces the season's copy, so a
 * finished season holds the CA of its last import. Comparing two seasons gives the CA swings
 * (Development for your squad, World for everyone). The save keeps no past CA, so the history
 * starts with the first import that stores it.
 */
import { fresh } from '../lib/fresh'
import { supabase } from '../lib/supabase'

export interface CaHistory {
  version: 1
  /** Season (start year) → FM unique id → CA */
  seasons: Record<string, Record<string, number>>
  /** Season → in-game date of the import its CA comes from */
  at: Record<string, string | null>
}

const BUCKET = 'world-data'
export const CA_HISTORY_NAME = 'ca-history.json.gz'

async function path(careerId: string): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const user = data.session?.user
  if (!user) throw new Error('Not signed in')
  return `${user.id}/${careerId}/${CA_HISTORY_NAME}`
}

const empty = (): CaHistory => ({ version: 1, seasons: {}, at: {} })

/** The career's CA history (empty when none stored yet). */
export async function loadCaHistory(careerId: string): Promise<CaHistory> {
  const p = await path(careerId)
  const dir = p.slice(0, p.lastIndexOf('/'))
  const { data: list, error: e1 } = await supabase.storage.from(BUCKET).list(dir)
  if (e1) throw new Error(e1.message)
  if (!list?.some((f) => f.name === CA_HISTORY_NAME)) return empty()
  const { data: blob, error } = await supabase.storage.from(BUCKET).download(p, ...fresh())
  if (error || !blob) throw new Error(error?.message ?? 'Download failed')
  const text = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
  const parsed = JSON.parse(text) as Partial<CaHistory>
  return { version: 1, seasons: parsed.seasons ?? {}, at: parsed.at ?? {} }
}

/** Stores this season's CA (replacing the season's earlier copy). */
export async function saveCaSeason(
  careerId: string,
  season: number,
  ca: Record<string, number>,
  gameDate: string | null,
): Promise<void> {
  const history = await loadCaHistory(careerId)
  history.seasons[String(season)] = ca
  history.at[String(season)] = gameDate
  const json = new Blob([JSON.stringify(history)])
  const blob = await new Response(json.stream().pipeThrough(new CompressionStream('gzip'))).blob()
  const { error } = await supabase.storage.from(BUCKET).upload(await path(careerId), blob, {
    upsert: true,
    contentType: 'application/gzip',
    cacheControl: '0',
  })
  if (error) throw new Error(error.message)
}

/** Unique id → CA from world rows (id first, CA at 9). */
export function caOfRows(rows: readonly (readonly unknown[])[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) if (typeof r[9] === 'number' && r[9] > 0) out[String(r[0])] = r[9]
  return out
}

export interface CaBase {
  /** The season compared with (start year). */
  season: number
  /** In-game date its CA is from. */
  at: string | null
  ca: Map<number, number>
}

/** Seasons that can be compared with `now` (before it), newest first. */
export function earlierSeasons(history: CaHistory | undefined, now: number | null): number[] {
  if (!history || now === null) return []
  return Object.keys(history.seasons)
    .map(Number)
    .filter((s) => s < now)
    .sort((a, b) => b - a)
}

/** The CA of a season before `now`: `pick` when stored, else the latest one before. */
export function caBase(
  history: CaHistory | undefined,
  now: number | null,
  pick?: number | null,
): CaBase | null {
  const seasons = earlierSeasons(history, now)
  if (!history || !seasons.length) return null
  const season = pick != null && seasons.includes(pick) ? pick : seasons[0]
  const ca = new Map<number, number>()
  for (const [id, v] of Object.entries(history.seasons[String(season)] ?? {})) ca.set(Number(id), v)
  return { season, at: history.at[String(season)] ?? null, ca }
}

/** The latest season stored (the season of the newest import). */
export function latestSeason(history: CaHistory | undefined): number | null {
  const keys = Object.keys(history?.seasons ?? {}).map(Number)
  return keys.length ? Math.max(...keys) : null
}
