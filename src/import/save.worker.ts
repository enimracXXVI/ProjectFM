/// <reference lib="webworker" />
// Reads an FM save in this worker with Pyodide (Python in the browser) and fmsave (MIT): the
// newest release (downloaded at each build) or, when that fails, the known-good copy.
// The file is mounted read-only with WORKERFS: its bytes are read as needed and never
// leave the computer. Pyodide and fmsave are served by ProjectFM itself.
import { buildWorld } from '../world/world'
import { summarizeDump } from './dump'
import { dumpFromSave, type SaveData } from './save'

interface PyodideLike {
  FS: {
    mkdirTree(path: string): void
    mount(type: unknown, opts: { files: File[] }, path: string): void
    unmount(path: string): void
    writeFile(path: string, data: string | Uint8Array): void
    readFile(path: string): Uint8Array
    unlink(path: string): void
    filesystems: { WORKERFS: { stream_ops: { read: (...a: unknown[]) => unknown } } }
    ErrnoError: new (code: number) => Error
  }
  unpackArchive(buffer: ArrayBuffer, format: string): void
  runPython(code: string): unknown
  pyimport(name: string): {
    extract: (
      path: string,
      check?: string | null,
      report?: boolean,
      outPath?: string,
      /** History years the app already holds in the current format (JSON list). */
      skipYears?: string,
      /** "all", or "main" / "side" for two readers at once. */
      part?: string,
    ) => string | null
  }
}

let ready: Promise<PyodideLike> | null = null

type ReaderCopy = 'latest' | 'known-good'

async function boot(base: string, copy: ReaderCopy): Promise<PyodideLike> {
  const indexURL = new URL('pyodide/', base).href
  const { loadPyodide } = (await import(/* @vite-ignore */ indexURL + 'pyodide.mjs')) as {
    loadPyodide: (o: { indexURL: string }) => Promise<PyodideLike>
  }
  const py = await loadPyodide({ indexURL })
  // A save that changes on disk while being read (FM saving over it) must not crash Python
  const ops = py.FS.filesystems.WORKERFS.stream_ops
  const read = ops.read
  ops.read = function (this: unknown, ...args: unknown[]) {
    try {
      return read.apply(this, args)
    } catch (error) {
      if (error instanceof py.FS.ErrnoError) throw error
      throw new py.FS.ErrnoError(29)
    }
  }
  // fmsave: the newest release (downloaded at build time) or the known-good copy
  // The address changes every time, so neither the browser nor GitHub's CDN (which keeps
  // files up to 10 minutes after a deploy) can hand back an old copy
  const fresh = (path: string) => {
    const url = new URL(path, base)
    url.searchParams.set('t', String(Date.now()))
    return fetch(url, { cache: 'no-store' })
  }
  const wheel = await (await fresh(`fmsave/fmsave-${copy}.whl`)).arrayBuffer()
  py.unpackArchive(wheel, 'wheel')
  py.FS.writeFile(
    '/home/pyodide/extract.py',
    // Never a cached copy: an old reader would silently miss newer data
    await (await fresh('fmsave/extract.py')).text(),
  )
  py.runPython('import sys; sys.path.insert(0, "/home/pyodide")')
  return py
}

self.onmessage = async (
  e: MessageEvent<{
    file: File
    base: string
    knownUids: number[]
    zstd?: Uint8Array
    copy?: ReaderCopy
    /** A player's name: the import result lists all the save holds for him. */
    check?: string
    /** Build the League report (every club's league and the evidence). */
    report?: boolean
    skipYears?: number[]
    /** Two readers at once: "main" (all but competitions, staff, scouts) or "side" (those). */
    part?: 'all' | 'main' | 'side'
  }>,
) => {
  try {
    const t0 = performance.now()
    ready ??= boot(e.data.base, e.data.copy ?? 'latest')
    const py = await ready
    const booted = performance.now()
    // A Zstandard frame to unpack (FM tactic files), with the save reader's own Zstandard
    if (e.data.zstd) {
      py.FS.writeFile('/tmp/in.zst', e.data.zstd)
      py.runPython(
        [
          'from fmsave._container import zstd',
          "with open('/tmp/in.zst', 'rb') as f:",
          '    data = zstd.ZstdDecompressor().decompress(f.read())',
          "with open('/tmp/out', 'wb') as f:",
          '    f.write(data)',
        ].join('\n'),
      )
      self.postMessage({ ok: true, bytes: py.FS.readFile('/tmp/out') })
      return
    }
    self.postMessage({ stage: 'reading' })
    try {
      py.FS.unmount('/save')
    } catch {
      // nothing mounted yet
    }
    py.FS.mkdirTree('/save')
    py.FS.mount(py.FS.filesystems.WORKERFS, { files: [e.data.file] }, '/save')
    // The result comes back as a file: one giant string from Python reached the browser as
    // garbage (312 million characters, December 2027 save)
    py.pyimport('extract').extract(
      '/save/' + e.data.file.name,
      e.data.check || null,
      !!e.data.report,
      '/tmp/out.json',
      JSON.stringify(e.data.skipYears ?? []),
      e.data.part ?? 'all',
    )
    const raw = new TextDecoder().decode(py.FS.readFile('/tmp/out.json'))
    py.FS.unlink('/tmp/out.json')
    let data: SaveData
    try {
      data = JSON.parse(raw) as SaveData
    } catch (error) {
      // What the reader handed back instead, so the import result shows the cause
      const text = raw
      throw new Error(
        `${error instanceof Error ? error.message : String(error)}; the reader returned` +
          ` (${text.length.toLocaleString('en')} characters) starting ${JSON.stringify(text.slice(0, 200))}`,
        { cause: error },
      )
    }
    const read = performance.now()
    const gzip = (value: unknown) =>
      new Response(
        new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip')),
      ).blob()
    if (e.data.part === 'side') {
      // The second reader: competitions, staff and scouts, World Staff as its file
      const staffWorld = data.worldStaff ? await gzip(data.worldStaff) : null
      const staffCount = data.worldStaff?.rows.length ?? 0
      delete data.worldStaff
      data.timings = {
        'loading the 2nd reader': Math.round((booted - t0) / 100) / 10,
        ...data.timings,
        'building World Staff file': Math.round((performance.now() - read) / 100) / 10,
      }
      self.postMessage({ ok: true, data, staffWorld, staffCount })
      return
    }
    // Every player, in the same shape as a Reader dump: squad import and world database
    const dump = dumpFromSave(data)
    delete data.dump
    const summary = summarizeDump(dump, e.data.knownUids)
    const world = await gzip(buildWorld(dump))
    // Every player's season stats: stored as their own file, not kept in memory
    const stats = data.worldStats ? await gzip(data.worldStats) : null
    const statsPlayers = data.worldStats ? new Set(data.worldStats.rows.map((r) => r[0])).size : 0
    delete data.worldStats
    // Archived seasons from the save's history: one stats file each
    const history = data.worldHistory
      ? {
          latestMine: data.worldHistory.latestMine,
          about: data.worldHistory.about ?? {},
          skipped: data.worldHistory.skipped ?? [],
          years: await Promise.all(
            Object.entries(data.worldHistory.years).map(async ([year, table]) => ({
              year: Number(year),
              blob: await gzip(table),
              players: new Set(table.rows.map((r) => r[0])).size,
            })),
          ),
        }
      : null
    delete data.worldHistory
    // Every staff profile: its own file too
    const staffWorld = data.worldStaff ? await gzip(data.worldStaff) : null
    const staffCount = data.worldStaff?.rows.length ?? 0
    delete data.worldStaff
    // Where the time went: loading the reader, the reader's own parts, building the files
    data.timings = {
      'loading the reader': Math.round((booted - t0) / 100) / 10,
      ...data.timings,
      'building World files': Math.round((performance.now() - read) / 100) / 10,
    }
    const readerVersion = String(py.runPython('import fmsave; fmsave.__version__'))
    self.postMessage({
      ok: true,
      data,
      summary,
      world,
      stats,
      statsPlayers,
      history,
      staffWorld,
      staffCount,
      readerVersion,
    })
  } catch (err) {
    self.postMessage({ ok: false, error: err instanceof Error ? err.message : String(err) })
  }
}
