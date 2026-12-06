import { fresh } from '../lib/fresh'
import { supabase } from '../lib/supabase'
import { CA_HISTORY_NAME } from './caHistory'
import { deleteCachedWorld, getCachedWorld, setCachedWorld } from './cache'
import type { SeasonStatsFile } from './stats'
import type { WorldFile } from './world'
import type { WorldStaffFile } from './staff'

const BUCKET = 'world-data'
const NAME = 'world.json.gz'

async function folder(careerId: string): Promise<string> {
  // Session stored on this device: no network round trip, works offline
  const { data } = await supabase.auth.getSession()
  const user = data.session?.user
  if (!user) throw new Error('Not signed in')
  return `${user.id}/${careerId}`
}

export async function uploadWorld(careerId: string, blob: Blob): Promise<void> {
  const path = `${await folder(careerId)}/${NAME}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { upsert: true, contentType: 'application/gzip', cacheControl: '0' })
  if (error) throw new Error(error.message)
}

/** A world file as uploaded (gzipped), opened. */
export const readWorldBlob = (blob: Blob): Promise<WorldFile> => unpack(blob)

function unpack(blob: Blob): Promise<WorldFile>
function unpack(blob: Blob, kind: 'stats'): Promise<SeasonStatsFile>
function unpack(blob: Blob, kind?: 'stats'): Promise<WorldFile | SeasonStatsFile> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./world.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (
      e: MessageEvent<{ ok: boolean; file?: WorldFile | SeasonStatsFile; error?: string }>,
    ) => {
      worker.terminate()
      if (e.data.ok) resolve(e.data.file!)
      else reject(new Error(e.data.error))
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'Could not open the world database.'))
    }
    worker.postMessage(kind ? { blob, kind } : blob)
  })
}

export interface LoadedWorld {
  file: WorldFile
  updatedAt: string
  /** True when the copy on this device was used (offline or already up to date). */
  fromCache: boolean
}

/**
 * The career's world database: from this device's cache when it is current (or when
 * offline), otherwise downloaded and cached. Null when none has been uploaded yet.
 */
export async function loadWorld(careerId: string): Promise<LoadedWorld | null> {
  const cached = await getCachedWorld(careerId)
  let remoteUpdated: string | null = null
  let dir: string | null = null
  try {
    dir = await folder(careerId)
    const { data, error } = await supabase.storage.from(BUCKET).list(dir)
    if (error) throw error
    const entry = data?.find((f) => f.name === NAME)
    if (!entry) return null
    remoteUpdated = entry.updated_at ?? entry.created_at ?? ''
  } catch {
    // Offline: fall back to the copy on this device
    if (cached)
      return { file: await unpack(cached.blob), updatedAt: cached.updatedAt, fromCache: true }
    throw new Error('The world database is not on this device yet and could not be downloaded.')
  }

  if (cached && cached.updatedAt === remoteUpdated) {
    return { file: await unpack(cached.blob), updatedAt: cached.updatedAt, fromCache: true }
  }
  const { data: blob, error } = await supabase.storage
    .from(BUCKET)
    .download(`${dir}/${NAME}`, ...fresh())
  if (error || !blob) throw new Error(error?.message ?? 'Download failed')
  await setCachedWorld(careerId, { updatedAt: remoteUpdated, blob })
  return { file: await unpack(blob), updatedAt: remoteUpdated, fromCache: false }
}

/** Removes the career's world database, world staff and season stats from Supabase and this device. */
export async function deleteWorld(careerId: string): Promise<void> {
  const dir = await folder(careerId)
  const seasons = await listStatsSeasons(careerId).catch(() => [] as number[])
  const { error } = await supabase.storage
    .from(BUCKET)
    .remove([
      `${dir}/${NAME}`,
      `${dir}/${STAFF_NAME}`,
      ...seasons.map((s) => `${dir}/${statsName(s)}`),
      `${dir}/${TOP_NAME}`,
      `${dir}/${CA_HISTORY_NAME}`,
    ])
  if (error) throw new Error(error.message)
  await deleteCachedWorld(careerId)
  await deleteCachedWorld(`${careerId}:${STAFF_NAME}`)
  for (const s of seasons) await deleteCachedWorld(`${careerId}:${statsName(s)}`)
}

// --- Season stats of every player (one file per season, replaced at each import) ---

const statsName = (season: number) => `stats-${season}.json.gz`

export async function uploadSeasonStats(
  careerId: string,
  season: number,
  blob: Blob,
): Promise<void> {
  const path = `${await folder(careerId)}/${statsName(season)}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { upsert: true, contentType: 'application/gzip', cacheControl: '0' })
  if (error) throw new Error(error.message)
}

/** Removes the stats files of these seasons. */
export async function deleteSeasonStats(careerId: string, seasons: number[]): Promise<void> {
  const dir = await folder(careerId)
  const { error } = await supabase.storage
    .from(BUCKET)
    .remove(seasons.map((s) => `${dir}/${statsName(s)}`))
  if (error) throw new Error(error.message)
}

/** Stored season stats files: start year and size in bytes. */
export async function listStatsFiles(
  careerId: string,
): Promise<{ season: number; size: number }[]> {
  const { data, error } = await supabase.storage.from(BUCKET).list(await folder(careerId))
  if (error) throw new Error(error.message)
  return (data ?? []).flatMap((f) => {
    const m = f.name.match(/^stats-(\d+)\.json\.gz$/)
    return m ? [{ season: Number(m[1]), size: Number(f.metadata?.size ?? 0) }] : []
  })
}

/** Seasons (start years) with stats stored, newest first. */
export async function listStatsSeasons(careerId: string): Promise<number[]> {
  const { data, error } = await supabase.storage.from(BUCKET).list(await folder(careerId))
  if (error) throw new Error(error.message)
  return (data ?? [])
    .map((f) => f.name.match(/^stats-(\d+)\.json\.gz$/)?.[1])
    .filter((x): x is string => !!x)
    .map(Number)
    .sort((a, b) => b - a)
}

/** The world staff file (every staff profile in the save). */
const STAFF_NAME = 'world-staff.json.gz'

export async function uploadWorldStaff(careerId: string, blob: Blob): Promise<void> {
  const path = `${await folder(careerId)}/${STAFF_NAME}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { upsert: true, contentType: 'application/gzip', cacheControl: '0' })
  if (error) throw new Error(error.message)
}

/** The world staff file: from this device when current (or offline), else downloaded; null when none yet. */
export async function loadWorldStaff(careerId: string): Promise<WorldStaffFile | null> {
  const key = `${careerId}:${STAFF_NAME}`
  const cached = await getCachedWorld(key)
  let updated = ''
  let dir = ''
  try {
    dir = await folder(careerId)
    const { data, error } = await supabase.storage.from(BUCKET).list(dir)
    if (error) throw error
    const entry = data?.find((f) => f.name === STAFF_NAME)
    if (!entry) return null
    updated = entry.updated_at ?? entry.created_at ?? ''
  } catch {
    if (cached) return unpack(cached.blob, 'stats') as unknown as Promise<WorldStaffFile>
    throw new Error('World Staff is not on this device yet and could not be downloaded.')
  }
  if (cached && cached.updatedAt === updated)
    return unpack(cached.blob, 'stats') as unknown as Promise<WorldStaffFile>
  const { data: blob, error } = await supabase.storage
    .from(BUCKET)
    .download(`${dir}/${STAFF_NAME}`, ...fresh())
  if (error || !blob) throw new Error(error?.message ?? 'Download failed')
  await setCachedWorld(key, { updatedAt: updated, blob })
  return unpack(blob, 'stats') as unknown as Promise<WorldStaffFile>
}

/** One season's stats: from this device when current (or offline), else downloaded. */
export async function loadSeasonStats(
  careerId: string,
  season: number,
): Promise<SeasonStatsFile | null> {
  const name = statsName(season)
  const key = `${careerId}:${name}`
  const cached = await getCachedWorld(key)
  let updated = ''
  let dir = ''
  try {
    dir = await folder(careerId)
    const { data, error } = await supabase.storage.from(BUCKET).list(dir)
    if (error) throw error
    const entry = data?.find((f) => f.name === name)
    if (!entry) return null
    updated = entry.updated_at ?? entry.created_at ?? ''
  } catch {
    if (cached) return unpack(cached.blob, 'stats')
    throw new Error('These season stats are not on this device yet and could not be downloaded.')
  }
  if (cached && cached.updatedAt === updated) return unpack(cached.blob, 'stats')
  const { data: blob, error } = await supabase.storage
    .from(BUCKET)
    .download(`${dir}/${name}`, ...fresh())
  if (error || !blob) throw new Error(error?.message ?? 'Download failed')
  await setCachedWorld(key, { updatedAt: updated, blob })
  return unpack(blob, 'stats')
}

// --- Each season's top leagues (benchmarks from the user's world), set when the season is first stored ---

const TOP_NAME = 'top-leagues.json'

/** Top leagues by season (start year): FM league ids. Empty when none stored (or offline). */
export async function loadTopLeagues(careerId: string): Promise<Record<string, number[]>> {
  try {
    const dir = await folder(careerId)
    const { data, error } = await supabase.storage.from(BUCKET).list(dir)
    if (error || !data?.some((f) => f.name === TOP_NAME)) return {}
    const { data: blob, error: e2 } = await supabase.storage
      .from(BUCKET)
      .download(`${dir}/${TOP_NAME}`, ...fresh())
    if (e2 || !blob) return {}
    const parsed = JSON.parse(await blob.text())
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export async function saveTopLeagues(
  careerId: string,
  top: Record<string, number[]>,
): Promise<void> {
  const path = `${await folder(careerId)}/${TOP_NAME}`
  const blob = new Blob([JSON.stringify(top)], { type: 'application/json' })
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { upsert: true, contentType: 'application/json', cacheControl: '0' })
  if (error) throw new Error(error.message)
}
