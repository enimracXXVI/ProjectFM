import { clsx } from 'clsx'
import { Check, FileUp } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type DragEvent } from 'react'
import { mergeImportPairs, tidyDevelopmentCopies } from '../data/api'
import { ErrorText } from '../components/form'
import { PageHeader } from '../components/ui'
import { useImports, usePlayers } from '../data/hooks'
import { nextReader, readSave, type ReadSaveResult } from '../import/readSave'
import { READER_VERSION } from '../import/save'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { historySkipYears } from '../world/history'
import { SaveImport } from './SaveImport'
import { TextInput } from '../components/TextInput'
import { formatDate } from '../lib/format'

/** Import: your FM save (.fm). */
export function Import() {
  const career = useCurrentCareer()
  const { historyYear } = useConfig()
  const imports = useImports(career.id)
  const latest =
    [...(imports.data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null
  const [error, setError] = useState<unknown>(null)
  const [dragging, setDragging] = useState(false)
  const [stage, setStage] = useState<Stage | null>(null)
  const [fileName, setFileName] = useState('')
  const [save, setSave] = useState<({ name: string } & ReadSaveResult) | null>(null)
  // Optional: a player whose every stats line in the save the result lists
  const [check, setCheck] = useState('')
  // Optional: the League report (every club's league and the evidence), a bit slower
  const [report, setReport] = useState(false)
  const { data: knownPlayers } = usePlayers(career.id)
  const qc = useQueryClient()
  // Older imports were logged twice: fold each pair into one line, once
  // and tidy development copies made before they were kept only on change (once per career)
  const hasPairs = (imports.data ?? []).some((i) => i.file_name === 'FM save')
  useEffect(() => {
    if (!imports.data) return
    const key = `projectfm.tidyCopies.${career.id}`
    let tidied = false
    try {
      tidied = localStorage.getItem(key) === '1'
    } catch {
      // no storage: the clean-up simply runs again, it changes nothing the second time
    }
    if (!hasPairs && tidied) return
    ;(async () => {
      const merged = hasPairs ? await mergeImportPairs(career.id) : 0
      const removed = tidied ? 0 : await tidyDevelopmentCopies(career.id)
      try {
        localStorage.setItem(key, '1')
      } catch {
        // see above
      }
      if (merged || removed) qc.invalidateQueries()
    })().catch(() => {})
  }, [imports.data, hasPairs, career.id, qc])

  // Closing or reloading the tab while importing asks first
  useEffect(() => {
    if (!stage) return
    const stay = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', stay)
    return () => window.removeEventListener('beforeunload', stay)
  }, [stage])

  const load = async (f: File | undefined) => {
    if (!f) return
    setError(null)
    setSave(null)
    if (!/\.fm$/i.test(f.name)) {
      setError(new Error('Choose your FM save file (.fm).'))
      return
    }
    setFileName(f.name)
    setStage('loading')
    try {
      const uids = (knownPlayers ?? []).map((p) => p.fm_uid).filter((u): u is number => u != null)
      // Past seasons already stored in the current format are not read again (faster)
      const skipYears = await historySkipYears(career.id, historyYear)
      const result = await readSave(
        f,
        uids,
        (s) => setStage(s === 'reading' ? 'reading' : 'loading'),
        check.trim() || undefined,
        report,
        skipYears,
      )
      // The save is read: SaveImport now writes it into the app (and reports when done)
      setStage('saving')
      setSave({ name: f.name, ...result })
    } catch (err) {
      setError(err)
      setStage(null)
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    load(e.dataTransfer.files[0])
  }

  return (
    <>
      <PageHeader title="Import" />

      {stage ? (
        // While importing, the whole app is covered: leaving this page would stop the save
        // from being written
        <div
          className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
          aria-modal="true"
          role="dialog"
          aria-label="Importing"
        >
          <div className="w-full max-w-lg">
            <ImportProgress stage={stage} fileName={fileName} />
          </div>
        </div>
      ) : (
        <label
          onDragOver={(e) => (e.preventDefault(), setDragging(true))}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={clsx(
            'group relative flex cursor-pointer flex-col items-center gap-3 overflow-hidden rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors',
            dragging
              ? 'border-accent bg-accent/10'
              : 'border-accent/30 bg-accent/[0.03] hover:border-accent/60 hover:bg-accent/[0.06]',
          )}
        >
          <span
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(34_197_94/0.12),transparent_60%)]"
            aria-hidden
          />
          <span className="relative grid size-16 place-items-center rounded-2xl bg-accent/15 text-accent ring-1 ring-accent/30 transition-transform group-hover:-translate-y-0.5">
            <FileUp className="size-8" aria-hidden />
          </span>
          <span className="relative text-lg font-bold">Choose your FM save</span>
          <span className="relative text-sm text-muted">
            <span className="hidden md:inline">or drop it here · </span>the .fm file from FM's save
            folder
          </span>
          <span className="relative mt-1 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-accent/20">
            Browse files
          </span>
          <input
            type="file"
            className="sr-only"
            onChange={(e) => (load(e.target.files?.[0]), (e.target.value = ''))}
          />
        </label>
      )}
      {!stage && <ReaderLine />}
      {!stage && (
        <label className="mt-3 flex max-w-xl items-start gap-3 py-1 text-sm">
          <input type="checkbox" checked={report} onChange={(e) => setReport(e.target.checked)} />
          <span className="grid gap-0.5 leading-5">
            <span>League report</span>
            <span className="text-xs text-muted">
              Every club&apos;s league and the evidence, as a file to download after the import.
              Changes nothing; the import takes a little longer.
            </span>
          </span>
        </label>
      )}
      {!stage && (
        <label className="mt-3 grid max-w-sm gap-1 text-xs text-muted">
          Check a player (optional): the result lists everything the save holds for him
          <TextInput
            value={check}
            onChange={(e) => setCheck(e.target.value)}
            placeholder="Name, e.g. Hugo Caroz"
            className="min-h-11 rounded-lg border border-border bg-surface-2 px-3 text-base text-text md:text-sm"
          />
        </label>
      )}
      <div className="mt-3">
        <ErrorText error={error} />
      </div>

      {save && (
        <SaveImport
          key={save.name + save.data.gameDate}
          data={save.data}
          summary={save.summary}
          world={save.world}
          stats={save.stats}
          history={save.history}
          reader={save.reader}
          statsPlayers={save.statsPlayers}
          staffWorld={save.staffWorld}
          staffCount={save.staffCount}
          fileName={save.name}
          onDone={() => setSave(null)}
          onBusy={(busy) => setStage((s) => (busy ? 'saving' : s === 'saving' ? null : s))}
        />
      )}

      {latest && (
        <p className="mt-6 text-sm text-muted">
          Last import: {formatDate(latest.created_at)}
          {latest.season ? ` · season ${latest.season}` : ''} · {latest.row_count} players
        </p>
      )}
    </>
  )
}

type Stage = 'loading' | 'reading' | 'saving'

const STEPS: [Stage, string, string][] = [
  ['loading', 'Loading the save reader', 'About 13 MB the first time, then kept on this device'],
  ['reading', 'Reading the save', 'Usually a minute or two'],
  ['saving', 'Saving into the app', 'Squad, staff, competitions, tactics and the world'],
]

/** Shown instead of the file picker while a save is being imported, so only one runs. */
function ImportProgress({ stage, fileName }: { stage: Stage; fileName: string }) {
  const at = STEPS.findIndex(([s]) => s === stage)
  return (
    <div
      className="rounded-xl border-2 border-accent/40 bg-surface p-5"
      role="status"
      aria-live="polite"
    >
      <p className="font-semibold">Importing {fileName}</p>
      {/* One segment per step: done, running (moving stripe), still to come */}
      <div className="mt-4 grid grid-cols-3 gap-1.5" aria-hidden>
        {STEPS.map(([s], i) => (
          <div key={s} className="relative h-2 overflow-hidden rounded-full bg-surface-2">
            {i < at && <div className="absolute inset-0 bg-accent" />}
            {i === at && (
              <div className="absolute inset-y-0 w-1/3 animate-[import-slide_1.2s_ease-in-out_infinite] rounded-full bg-accent" />
            )}
          </div>
        ))}
      </div>
      <ol className="mt-4 grid gap-2 text-sm">
        {STEPS.map(([s, label, hint], i) => (
          <li key={s} className="flex items-start gap-2">
            <span
              className={clsx(
                'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border text-[11px]',
                i < at && 'border-accent bg-accent text-bg',
                i === at && 'border-accent text-accent',
                i > at && 'border-border text-muted',
              )}
            >
              {i < at ? <Check className="size-3.5" aria-hidden /> : i + 1}
            </span>
            <span className={clsx(i > at && 'text-muted')}>
              <span className={clsx(i === at && 'font-semibold')}>{label}</span>
              {i === at && <span className="block text-xs text-muted">{hint}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * Which reader the next import uses, shown before choosing the save: the reader is fetched
 * fresh at each import, but the app itself may be an older copy until it is reloaded.
 */
function ReaderLine() {
  const { data, isPending } = useQuery({
    queryKey: ['nextReader'],
    queryFn: nextReader,
    staleTime: 0,
    refetchOnWindowFocus: true,
  })
  if (isPending) return <p className="mt-2 text-sm text-muted">Checking the save reader…</p>
  if (!data?.reader)
    return (
      <p className="mt-2 text-sm text-amber-300">
        Could not check the save reader (offline?). This app copy has reader {READER_VERSION}.
      </p>
    )
  const behind = data.reader > READER_VERSION
  return (
    <p className={clsx('mt-2 text-sm', behind ? 'text-amber-300' : 'text-muted')}>
      Next import: ProjectFM reader {data.reader}
      {data.fmsave ? ` · fmsave ${data.fmsave}` : ''}
      {behind
        ? ` · this app copy is older (reader ${READER_VERSION}): reload the app before importing`
        : ''}
    </p>
  )
}
