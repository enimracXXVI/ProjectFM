import { useMutation, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Download, LoaderCircle, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useConfirm } from '../components/confirm'
import { Crest } from '../components/Crest'
import { Button, ErrorText } from '../components/form'
import { Card, PageHeader } from '../components/ui'
import {
  backupFileName,
  careerExists,
  createBackup,
  readBackupFile,
  restoreBackup,
} from '../lib/backup'
import { useCareer } from '../lib/career'
import type { Career } from '../data/db'
import { CareerEdit } from './CareerEdit'
import { CareerForm } from './CareerForm'

export function Careers() {
  const { careers, current, setCurrentId } = useCareer()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [backupError, setBackupError] = useState<unknown>(null)

  return (
    <>
      <PageHeader
        title="Careers"
        actions={
          !adding && (
            <>
              <Button variant="ghost" onClick={() => setRestoring((r) => !r)}>
                Restore backup
              </Button>
              <Button onClick={() => setAdding(true)}>New career</Button>
            </>
          )
        }
      />
      {restoring && <RestoreCard onDone={() => setRestoring(false)} />}
      {!!backupError && (
        <div className="mb-4">
          <ErrorText error={backupError} />
        </div>
      )}
      {adding && (
        <Card className="mb-4">
          <h2 className="mb-3 font-semibold">New career</h2>
          <CareerForm onDone={() => setAdding(false)} />
        </Card>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {careers.map((c) =>
          editing === c.id ? (
            <li key={c.id} className="sm:col-span-2 xl:col-span-3">
              <Card>
                <h2 className="mb-4 font-semibold">Edit {c.name}</h2>
                <CareerEdit career={c} onDone={() => setEditing(null)} />
              </Card>
            </li>
          ) : (
            <li key={c.id} className="relative">
              <button
                type="button"
                onClick={() => setCurrentId(c.id)}
                aria-current={c.id === current?.id}
                className={clsx(
                  'relative flex w-full items-center gap-4 overflow-hidden card p-5 pr-14 text-left transition-colors',
                  c.id === current?.id ? 'border-accent/70' : 'hover:border-accent/40',
                )}
              >
                {c.id === current?.id && (
                  <span
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgb(34_197_94/0.16),transparent_60%)]"
                    aria-hidden
                  />
                )}
                <Crest
                  url={c.crest_url}
                  className="relative size-16 drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)]"
                />
                <span className="relative min-w-0">
                  {c.id === current?.id && (
                    <span className="mb-0.5 block text-[10px] font-semibold tracking-widest text-accent uppercase">
                      Current career
                    </span>
                  )}
                  <span className="block text-lg font-bold">{c.name}</span>
                  <span className="block text-sm text-accent">{c.club}</span>
                  <span className="block text-xs text-muted">
                    {[c.nation, [c.start_season, c.current_season].filter(Boolean).join(' → ')]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </button>
              <div className="absolute top-2 right-2 grid">
                <button
                  type="button"
                  aria-label={`Edit ${c.name}`}
                  title="Edit"
                  onClick={() => setEditing(c.id)}
                  className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
                <BackupButton career={c} onError={setBackupError} />
              </div>
            </li>
          ),
        )}
      </ul>
    </>
  )
}

/** Downloads the career's backup file (its rows, files and the Settings). */
function BackupButton({ career, onError }: { career: Career; onError: (error: unknown) => void }) {
  const [step, setStep] = useState('')
  const backup = useMutation({
    mutationFn: () => (onError(null), createBackup(career.id, setStep)),
    onSuccess: (blob) => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = backupFileName(career.name)
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    },
    onSettled: () => setStep(''),
    onError: (e) =>
      onError(new Error(`Backup of ${career.name} failed: ${e instanceof Error ? e.message : e}`)),
  })
  return (
    <button
      type="button"
      aria-label={`Download a backup of ${career.name}`}
      title={backup.isPending ? `Backing up: ${step}` : 'Download backup'}
      disabled={backup.isPending}
      onClick={() => backup.mutate()}
      className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text disabled:opacity-60"
    >
      {backup.isPending ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
      ) : (
        <Download className="size-4" aria-hidden />
      )}
    </button>
  )
}

/** Restores a career from a backup file: as it was, replacing it if it is still here. */
function RestoreCard({ onDone }: { onDone: () => void }) {
  const { setCurrentId } = useCareer()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [file, setFile] = useState<File | null>(null)
  const [withSettings, setWithSettings] = useState(false)
  const [step, setStep] = useState('')
  const restore = useMutation({
    mutationFn: async () => {
      const backup = await readBackupFile(file!)
      const name = String(backup.career.name)
      const replace = await careerExists(backup.career.id)
      const ok = await confirm(
        replace
          ? {
              title: `Replace “${name}”?`,
              message: `“${name}” is still here. Everything in it now (squad, history, staff, tactics, notes, world database) is replaced by the backup of ${backup.createdAt.slice(0, 10)}.`,
              confirmLabel: 'Replace',
              danger: true,
              typeToConfirm: name,
            }
          : {
              title: `Restore “${name}”?`,
              message: `The career comes back as it was on ${backup.createdAt.slice(0, 10)}.`,
              confirmLabel: 'Restore',
            },
      )
      if (!ok) return null
      return restoreBackup(backup, { settings: withSettings }, setStep)
    },
    onSuccess: async (id) => {
      if (!id) return
      await qc.invalidateQueries()
      setCurrentId(id)
      onDone()
    },
    onSettled: () => setStep(''),
  })
  return (
    <Card className="mb-4">
      <h2 className="font-semibold">Restore a backup</h2>
      <p className="mt-1 text-sm text-muted">
        Pick a backup downloaded with the download button on a career. The career comes back as it
        was then, replacing it if it is still here.
      </p>
      <div className="mt-3 grid gap-3">
        <input
          type="file"
          accept=".gz,.json,application/gzip,application/json"
          aria-label="Backup file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-border file:bg-surface-2 file:px-4 file:text-sm file:font-semibold file:text-text"
        />
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-5"
            checked={withSettings}
            onChange={(e) => setWithSettings(e.target.checked)}
          />
          <span>
            Also restore Settings
            <span className="block text-xs text-muted">
              Replaces your current settings (roles, columns, colours…) with the ones in the backup.
            </span>
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={!file || restore.isPending} onClick={() => restore.mutate()}>
            {restore.isPending ? 'Restoring…' : 'Restore'}
          </Button>
          <Button variant="ghost" onClick={onDone} disabled={restore.isPending}>
            Cancel
          </Button>
          {step && <span className="text-sm text-muted">{step}</span>}
        </div>
        <ErrorText error={restore.error} />
      </div>
    </Card>
  )
}
