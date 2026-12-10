import { fresh } from '../lib/fresh'
import { supabase } from '../lib/supabase'
import { getCachedWorld, setCachedWorld, deleteCachedWorld } from '../world/cache'
import type { CompetitionsFile } from './types'
import { gunzipText, gzipJson } from '../lib/gzip'
import { careerFolder, WORLD_BUCKET } from '../lib/storage'

const BUCKET = WORLD_BUCKET

const folder = (careerId: string) => careerFolder(careerId, 'competitions')

const cacheKey = (careerId: string, season: number) => `competitions:${careerId}:${season}`

const gzip = gzipJson

async function gunzip(blob: Blob): Promise<CompetitionsFile> {
  return JSON.parse(await gunzipText(blob)) as CompetitionsFile
}

/**
 * Saves a season's competitions, merged into the copy already stored: FM drops old match
 * reports and per-match player rows as the season goes on, so what an earlier import read is
 * kept (newer data wins where both have the same match).
 */
export async function uploadCompetitions(careerId: string, file: CompetitionsFile): Promise<void> {
  if (file.season == null) return
  const path = `${await folder(careerId)}/${file.season}.json.gz`
  const { data: old, error: readError } = await supabase.storage
    .from(BUCKET)
    .download(path, ...fresh())
  // Never overwrite a stored season with a partial one: only a season never saved starts afresh
  if (readError && !/not.?found|404|400/i.test(readError.message + JSON.stringify(readError)))
    throw new Error(`Could not read the stored ${file.season} season: ${readError.message}`)
  const merged = old ? mergeCompetitions(await gunzip(old), file) : file
  const { error } = await supabase.storage.from(BUCKET).upload(path, await gzip(merged), {
    upsert: true,
    contentType: 'application/gzip',
    cacheControl: '0',
  })
  if (error) throw new Error(error.message)
}

/** Seasons saved for the career, newest first. */
export async function listSeasons(
  careerId: string,
): Promise<{ season: number; updatedAt: string }[]> {
  const { data, error } = await supabase.storage.from(BUCKET).list(await folder(careerId))
  if (error) throw new Error(error.message)
  return (data ?? [])
    .map((f) => ({
      season: Number(f.name.split('.')[0]),
      updatedAt: f.updated_at ?? f.created_at ?? '',
    }))
    .filter((s) => Number.isFinite(s.season))
    .sort((a, b) => b.season - a.season)
}

/** One season, from this device when it is current (or offline), else downloaded. */
export async function loadSeason(
  careerId: string,
  season: number,
  updatedAt: string | null,
): Promise<CompetitionsFile> {
  const key = cacheKey(careerId, season)
  const cached = await getCachedWorld(key)
  if (cached && (updatedAt === null || cached.updatedAt === updatedAt)) return gunzip(cached.blob)
  const { data: blob, error } = await supabase.storage
    .from(BUCKET)
    .download(`${await folder(careerId)}/${season}.json.gz`, ...fresh())
  if (error || !blob) {
    if (cached) return gunzip(cached.blob)
    throw new Error(error?.message ?? 'Download failed')
  }
  await setCachedWorld(key, { updatedAt: updatedAt ?? '', blob })
  return gunzip(blob)
}

/** Removes every saved season of the career. */
export async function deleteCompetitions(careerId: string): Promise<void> {
  const seasons = await listSeasons(careerId).catch(() => [])
  if (!seasons.length) return
  const dir = await folder(careerId)
  const { error } = await supabase.storage
    .from(BUCKET)
    .remove(seasons.map((s) => `${dir}/${s.season}.json.gz`))
  if (error) throw new Error(error.message)
  for (const s of seasons) await deleteCachedWorld(cacheKey(careerId, s.season))
}

const unionBy = <T>(older: T[] | undefined, newer: T[] | undefined, key: (x: T) => string) => {
  const out = new Map<string, T>()
  for (const x of older ?? []) out.set(key(x), x)
  for (const x of newer ?? []) out.set(key(x), x)
  return [...out.values()]
}

/** The newer file, plus whatever only the older one still holds. */
export function mergeCompetitions(
  older: CompetitionsFile | null,
  newer: CompetitionsFile,
): CompetitionsFile {
  if (!older || older.club !== newer.club) return newer
  const fixtureKey = (f: CompetitionsFile['competitions'][number]['fixtures'][number]) =>
    `${f.date}_${f.home}_${f.away}`
  const competitions = newer.competitions.map((c) => {
    const was = older.competitions.find((o) => o.id === c.id)
    if (!was) return c
    const oldFixtures = new Map(was.fixtures.map((f) => [fixtureKey(f), f]))
    const fixtures = c.fixtures.map((f) => {
      const o = oldFixtures.get(fixtureKey(f))
      if (!o) return f
      // A score read earlier stays when the newer read has none (fmsave does not decode
      // every score), and so do goal times and penalties
      const scored = f.hg === null && o.hg !== null ? { ...f, hg: o.hg, ag: o.ag, played: true } : f
      return !scored.events?.length && o.events?.length
        ? { ...scored, events: o.events, pens: scored.pens ?? o.pens }
        : scored
    })
    // Played games the save has dropped since (cup rounds, last season's games) stay; unplayed
    // ones may have moved, so only the newer file's count
    const now = new Set(fixtures.map(fixtureKey))
    for (const o of was.fixtures) if (o.played && !now.has(fixtureKey(o))) fixtures.push(o)
    return { ...c, fixtures }
  })
  for (const o of older.competitions)
    if (!competitions.some((c) => c.id === o.id)) competitions.push(o)
  return {
    ...newer,
    competitions,
    playerMatches: unionBy(
      older.playerMatches,
      newer.playerMatches,
      (m) => `${m.comp}_${m.date}_${m.uniqueId ?? m.name}`,
    ),
    squads: unionBy(older.squads, newer.squads, (s) => `${s.date}_${s.home}_${s.away}`),
    injuries: unionBy(older.injuries, newer.injuries, (i) => `${i.uniqueId}_${i.date}_${i.cause}`),
  }
}
