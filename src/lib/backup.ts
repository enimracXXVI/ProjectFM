import { supabase } from './supabase'

/**
 * A career's backup: one gzipped JSON file with the career, every table row that belongs to it,
 * the user's Settings and every file stored for it (world database, season stats, competitions,
 * CA history, crest and kits). Restoring puts it all back under the same ids, so links between
 * rows (a note's player, a match's tactic, plans naming teammates) stay intact.
 */

export const BACKUP_FORMAT = 'projectfm-backup'
export const BACKUP_VERSION = 1

/** The career's tables, in the order they are restored (rows that others point to first). */
export const BACKUP_TABLES = [
  'imports',
  'players',
  'player_snapshots',
  'staff',
  'tactics',
  'match_log',
  'notes',
] as const
export type BackupTable = (typeof BACKUP_TABLES)[number]

type Row = Record<string, unknown>

export interface BackupFile {
  bucket: string
  /** Path inside the career's folder (after `<user id>/<career id>/`). */
  path: string
  type: string
  /** The file as a data: URL (base64). */
  data: string
}

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: number
  createdAt: string
  career: Row & { id: string; name: string }
  tables: Record<BackupTable, Row[]>
  settings: Row[]
  files: BackupFile[]
}

/** Buckets holding a career's files, each in `<user id>/<career id>/`. */
const BUCKETS = ['world-data', 'career-images'] as const

/** Rows without their owner, so they can be restored into any account. */
export const withoutOwner = (rows: Row[]): Row[] => rows.map(({ user_id: _owner, ...rest }) => rest)

/** Checks a parsed file is a backup this version of the app can restore. */
export function validateBackup(data: unknown): Backup {
  const b = data as Partial<Backup> | null
  if (!b || typeof b !== 'object' || b.format !== BACKUP_FORMAT)
    throw new Error('This is not a ProjectFM backup.')
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION)
    throw new Error('This backup was made by a newer version of the app. Update the app first.')
  if (!b.career || typeof b.career.id !== 'string' || !b.tables || typeof b.tables !== 'object')
    throw new Error('This backup is incomplete.')
  for (const t of BACKUP_TABLES)
    if (b.tables[t] !== undefined && !Array.isArray(b.tables[t]))
      throw new Error(`This backup is damaged (${t}).`)
  return {
    ...(b as Backup),
    tables: Object.fromEntries(
      BACKUP_TABLES.map((t) => [t, b.tables![t] ?? []]),
    ) as Backup['tables'],
    settings: Array.isArray(b.settings) ? b.settings : [],
    files: Array.isArray(b.files) ? b.files : [],
  }
}

/** A career image's address pointed at the restored copy: same path, this account's folder. */
export function moveImageUrl(
  url: unknown,
  fromFolder: string,
  toFolder: string,
): string | null | undefined {
  if (typeof url !== 'string') return url as null | undefined
  return url.replace(`/career-images/${fromFolder}/`, `/career-images/${toFolder}/`)
}

/** File name for a career's backup: “ProjectFM backup - <career> - <date>.json.gz”. */
export function backupFileName(careerName: string, date = new Date()): string {
  const safe = careerName.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'career'
  return `ProjectFM backup - ${safe} - ${date.toISOString().slice(0, 10)}.json.gz`
}

// --- Reading and writing Supabase ---

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

async function userId(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('Not signed in')
  return id
}

/** Every row of a table for the career, a page at a time (Supabase returns at most 1000). */
async function allRows(table: string, careerId: string): Promise<Row[]> {
  const out: Row[] = []
  for (let from = 0; ; from += 1000) {
    const page = check(
      await supabase
        .from(table)
        .select('*')
        .eq('career_id', careerId)
        .order('id')
        .range(from, from + 999),
    ) as Row[]
    out.push(...page)
    if (page.length < 1000) return out
  }
}

/** Every file under a folder of a bucket, subfolders included: paths relative to the folder. */
async function listFiles(bucket: string, folder: string, sub = ''): Promise<string[]> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .list(sub ? `${folder}/${sub}` : folder, { limit: 1000 })
  if (error) throw new Error(error.message)
  const out: string[] = []
  for (const f of data ?? []) {
    const path = sub ? `${sub}/${f.name}` : f.name
    // Folders come back without an id
    if (f.id === null) out.push(...(await listFiles(bucket, folder, path)))
    else out.push(path)
  }
  return out
}

const toDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('Could not read a file.'))
    reader.readAsDataURL(blob)
  })

const fromDataUrl = async (url: string): Promise<Blob> => (await fetch(url)).blob()

async function gzipJson(data: unknown): Promise<Blob> {
  const json = new Blob([JSON.stringify(data)], { type: 'application/json' })
  return new Response(json.stream().pipeThrough(new CompressionStream('gzip'))).blob()
}

/** Reads a backup file, gzipped (as the app writes it) or plain JSON. */
export async function readBackupFile(file: Blob): Promise<Backup> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  const gzipped = head[0] === 0x1f && head[1] === 0x8b
  const text = gzipped
    ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text()
    : await file.text()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('This file could not be read as a ProjectFM backup.')
  }
  return validateBackup(parsed)
}

/** Builds a career's backup file. `progress` gets a short line on what is being done. */
export async function createBackup(
  careerId: string,
  progress: (step: string) => void = () => {},
): Promise<Blob> {
  const uid = await userId()
  progress('Career and settings')
  const career = check(
    await supabase.from('careers').select('*').eq('id', careerId).single(),
  ) as Backup['career']
  const settings = check(await supabase.from('app_settings').select('*')) as Row[]
  const tables = {} as Backup['tables']
  for (const t of BACKUP_TABLES) {
    progress(`Table ${t}`)
    tables[t] = await allRows(t, careerId)
  }
  const files: BackupFile[] = []
  const folder = `${uid}/${careerId}`
  for (const bucket of BUCKETS) {
    for (const path of await listFiles(bucket, folder)) {
      progress(`File ${path}`)
      const { data, error } = await supabase.storage.from(bucket).download(`${folder}/${path}`)
      if (error || !data) throw new Error(`Could not download ${path}: ${error?.message ?? ''}`)
      files.push({ bucket, path, type: data.type, data: await toDataUrl(data) })
    }
  }
  progress('Packing')
  const backup: Backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    career,
    tables,
    settings,
    files,
  }
  return gzipJson(backup)
}

/** Whether the backup's career is still in this account (a restore then replaces it). */
export async function careerExists(careerId: string): Promise<boolean> {
  const rows = check(await supabase.from('careers').select('id').eq('id', careerId)) as Row[]
  return rows.length > 0
}

/**
 * Restores a backup: the career (replacing it when it still exists), its rows and files, and,
 * when asked, the Settings. Returns the career id.
 */
export async function restoreBackup(
  backup: Backup,
  { settings }: { settings: boolean },
  progress: (step: string) => void = () => {},
): Promise<string> {
  const uid = await userId()
  const id = backup.career.id
  const folder = `${uid}/${id}`
  const oldOwner = typeof backup.career.user_id === 'string' ? backup.career.user_id : uid

  if (await careerExists(id)) {
    progress('Removing the current copy')
    // Its rows go with it (the tables cascade); its world files are replaced below
    check(await supabase.from('careers').delete().eq('id', id))
    const old = await listFiles('world-data', folder)
    if (old.length) {
      const { error } = await supabase.storage
        .from('world-data')
        .remove(old.map((p) => `${folder}/${p}`))
      if (error) throw new Error(error.message)
    }
  }

  for (const f of backup.files) {
    progress(`File ${f.path}`)
    const { error } = await supabase.storage
      .from(f.bucket)
      .upload(`${folder}/${f.path}`, await fromDataUrl(f.data), {
        upsert: true,
        contentType: f.type || undefined,
        cacheControl: f.bucket === 'career-images' ? '31536000' : '0',
      })
    if (error) throw new Error(`Could not upload ${f.path}: ${error.message}`)
  }

  progress('Career')
  const [career] = withoutOwner([backup.career])
  for (const slot of ['crest_url', 'kit_home_url', 'kit_away_url', 'kit_third_url'])
    if (slot in career) career[slot] = moveImageUrl(career[slot], `${oldOwner}/${id}`, folder)
  check(await supabase.from('careers').insert(career))

  for (const t of BACKUP_TABLES) {
    const rows = withoutOwner(backup.tables[t])
    for (let i = 0; i < rows.length; i += 500) {
      progress(`Table ${t} (${Math.min(i + 500, rows.length)} of ${rows.length})`)
      check(await supabase.from(t).insert(rows.slice(i, i + 500)))
    }
  }

  if (settings && backup.settings.length) {
    progress('Settings')
    const rows = backup.settings.map(({ id: _id, ...rest }) => ({ ...rest, user_id: uid }))
    check(await supabase.from('app_settings').upsert(rows, { onConflict: 'user_id,key' }))
  }
  return id
}
