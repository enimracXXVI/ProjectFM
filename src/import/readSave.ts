import type { DumpSummary } from './dump'
import type { SaveData } from './save'

export interface ReadSaveResult {
  data: SaveData
  /** Squad and scouts, as from a Reader dump. */
  summary: DumpSummary
  /** Gzipped world file (all players). */
  world: Blob
  /** Gzipped season stats of every player, and how many players have stats. */
  stats: Blob | null
  statsPlayers: number
  /** Archived seasons from the save's history (year as the save keeps it), gzipped. */
  history: SaveHistory | null
  /** Gzipped world staff file (every staff profile), and how many people are in it. */
  staffWorld: Blob | null
  staffCount: number
  /** The fmsave version that read the save, and why the newest was not used (if so). */
  reader: {
    version: string
    latestError?: string
    latestVersion?: string
    /** Seconds the reading took from start to end, a failed newest reader included. */
    seconds?: number
  }
}

export interface SaveHistory {
  /** The most recent year the user's own players have archived stats in. */
  latestMine: number | null
  /** Per FM history year: players with minutes, and how many are the user's. */
  about: Record<string, { players: number; mine: number; noMinutes?: number }>
  years: { year: number; blob: Blob; players: number }[]
  /** Years not read again: the app already holds them in the current format. */
  skipped?: number[]
}

type ReaderCopy = 'latest' | 'known-good'

function runReader(
  file: File,
  knownUids: number[],
  onStage: (stage: string) => void,
  copy: ReaderCopy,
  check?: string,
  report?: boolean,
  skipYears?: number[],
): Promise<Omit<ReadSaveResult, 'reader'> & { readerVersion: string }> {
  // Two readers at once where the device can take it: the second reads competitions, staff
  // and scouts while the first reads the rest (the same result, in less time)
  if (!check && !report && twoReaders())
    return (
      Promise.all([
        runPart(file, knownUids, onStage, copy, skipYears, 'main'),
        runPart(file, knownUids, () => {}, copy, skipYears, 'side'),
      ])
        .then(([main, side]) => {
          const s = side.data
          const data = { ...main.data }
          for (const k of [
            'competitions',
            'competitionsError',
            'staff',
            'staffError',
            'worldStaffError',
            'scouts',
            'scoutsError',
          ] as const)
            if (k in s)
              (data as unknown as Record<string, unknown>)[k] = (
                s as unknown as Record<string, unknown>
              )[k]
          data.timings = { ...main.data.timings, ...s.timings }
          return { ...main, data, staffWorld: side.staffWorld, staffCount: side.staffCount }
        })
        // Not enough memory for two, or one failed: one reader, as before
        .catch(() => runPart(file, knownUids, onStage, copy, skipYears, 'all'))
    )
  return runPart(file, knownUids, onStage, copy, skipYears, 'all', check, report)
}

/** A computer (not a phone or tablet) with cores to spare: two readers at once. */
function twoReaders(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number }
  if (/Mobi|Android|iPhone|iPad/i.test(nav.userAgent)) return false
  if ((nav.hardwareConcurrency ?? 0) < 4) return false
  return (nav.deviceMemory ?? 8) >= 8
}

function runPart(
  file: File,
  knownUids: number[],
  onStage: (stage: string) => void,
  copy: ReaderCopy,
  skipYears: number[] | undefined,
  part: 'all' | 'main' | 'side',
  check?: string,
  report?: boolean,
): Promise<Omit<ReadSaveResult, 'reader'> & { readerVersion: string }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./save.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (
      e: MessageEvent<
        {
          ok?: boolean
          stage?: string
          error?: string
          readerVersion?: string
        } & Partial<ReadSaveResult>
      >,
    ) => {
      if (e.data.stage) return onStage(e.data.stage)
      worker.terminate()
      if (e.data.ok)
        resolve({
          data: e.data.data!,
          summary: e.data.summary!,
          world: e.data.world!,
          stats: e.data.stats ?? null,
          statsPlayers: e.data.statsPlayers ?? 0,
          history: e.data.history ?? null,
          staffWorld: e.data.staffWorld ?? null,
          staffCount: e.data.staffCount ?? 0,
          readerVersion: e.data.readerVersion ?? '?',
        })
      else reject(new Error(e.data.error))
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'Could not read the save.'))
    }
    onStage('loading')
    worker.postMessage({
      file,
      knownUids,
      copy,
      check,
      report,
      skipYears,
      part,
      base: new URL(import.meta.env.BASE_URL, location.href).href,
    })
  })
}

/**
 * The reader the next import will use: the ProjectFM reader version in the extract.py now
 * online (the import always fetches it fresh) and the newest fmsave. Null when offline.
 */
export async function nextReader(): Promise<{ reader: number | null; fmsave: string | null }> {
  const base = new URL(import.meta.env.BASE_URL, location.href)
  const fresh = (path: string) => {
    const url = new URL(path, base)
    url.searchParams.set('t', String(Date.now()))
    return fetch(url, { cache: 'no-store' })
  }
  const [code, versions] = await Promise.all([
    fresh('fmsave/extract.py')
      .then((r) => r.text())
      .catch(() => ''),
    readerVersions(),
  ])
  const m = code.match(/^READER_VERSION = (\d+)/m)
  return { reader: m ? Number(m[1]) : null, fmsave: versions?.version ?? null }
}

/** The newest and known-good fmsave versions this build carries. */
async function readerVersions(): Promise<{ version: string; fallback: string } | null> {
  try {
    const url = new URL(
      'fmsave/fmsave-latest.json',
      new URL(import.meta.env.BASE_URL, location.href),
    )
    // Never an old copy from GitHub's CDN
    url.searchParams.set('t', String(Date.now()))
    return (await (await fetch(url, { cache: 'no-store' })).json()) as {
      version: string
      fallback: string
    }
  } catch {
    return null
  }
}

/**
 * Reads an FM save in a worker with Pyodide + fmsave: the newest fmsave release first and,
 * if that fails on this save, the known-good copy. The first time, the browser downloads
 * the Python runtime (about 13 MB, served by ProjectFM); `onStage` reports progress.
 */
export async function readSave(
  file: File,
  knownUids: number[],
  onStage: (stage: string) => void,
  /** A player's name: the result lists all the save holds for him. */
  check?: string,
  /** Build the League report too. */
  report?: boolean,
  /** History years the app already holds in the current format: not read again. */
  skipYears?: number[],
): Promise<ReadSaveResult> {
  const began = performance.now()
  const since = (t: number) => Math.round((performance.now() - t) / 100) / 10
  const versions = await readerVersions()
  try {
    const { readerVersion, ...r } = await runReader(
      file,
      knownUids,
      onStage,
      'latest',
      check,
      report,
      skipYears,
    )
    return { ...r, reader: { version: readerVersion, seconds: since(began) } }
  } catch (error) {
    const failed = since(began)
    // Same version both ways: nothing else to try
    if (versions && versions.version === versions.fallback) throw error
    const { readerVersion, ...r } = await runReader(
      file,
      knownUids,
      onStage,
      'known-good',
      check,
      report,
      skipYears,
    )
    // The failed try counts in the time too
    r.data.timings = { 'newest reader (failed)': failed, ...r.data.timings }
    return {
      ...r,
      reader: {
        seconds: since(began),
        version: readerVersion,
        latestVersion: versions?.version,
        latestError: error instanceof Error ? error.message : String(error),
      },
    }
  }
}

/**
 * Unpacks a Zstandard frame with the save reader's Python runtime (downloaded once, then kept
 * on this device). Used for FM tactic files that FM compressed itself.
 */
export function unzstd(frame: Uint8Array): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./save.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ ok?: boolean; bytes?: Uint8Array; error?: string }>) => {
      worker.terminate()
      if (e.data.ok && e.data.bytes) resolve(e.data.bytes)
      else reject(new Error(e.data.error || 'Could not unpack the file.'))
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'Could not unpack the file.'))
    }
    worker.postMessage({
      zstd: frame,
      base: new URL(import.meta.env.BASE_URL, location.href).href,
    })
  })
}
