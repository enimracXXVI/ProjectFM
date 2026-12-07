import { useMutation, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { MobileOptions } from '../components/MobileOptions'
import { Plus, Upload, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useUrlState } from '../lib/urlState'
import { DbUpdateNotice } from '../components/DbUpdateNotice'
import { Button, ErrorText } from '../components/form'
import { PageHeader, ImportButton, Placeholder } from '../components/ui'
import { isMissingTable, saveTactic } from '../data/api'
import { usePlayers, useTactics } from '../data/hooks'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { useFoot } from '../lib/useFoot'
import { bestXi } from '../tactics/analysis'
import { FORMATIONS } from '../tactics/positions'
import { defaultTeamCodes, fromSave } from '../tactics/fm'
import { readFmf } from '../tactics/fmfRead'
import { unzstd } from '../import/readSave'
import { useLearnFileVersion } from '../lib/fileVersion'
import { FM_TEMPLATES, templateTactic } from '../tactics/templates'
import { TacticEditor } from './tactics/Editor'

export function Tactics() {
  const career = useCurrentCareer()
  const foot = useFoot()
  const { data: tactics, error, isPending } = useTactics(career.id)
  const [selected, setSelected] = useUrlState<string | null>('tactic', null)
  const qc = useQueryClient()
  const config = useConfig()
  const create = useMutation({
    mutationFn: () =>
      saveTactic(career.id, null, {
        name: 'New tactic',
        mentality: config.fmCodes.mentalities[3] ?? null,
        slots: FORMATIONS['4-3-3'].map((position) => ({ position })),
        instructions: { team: defaultTeamCodes(config.teamInstructions) },
      }),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ['tactics'] })
      setSelected(t.id)
    },
  })
  // An FM tactic file: shape, roles and instructions as in FM, best XI from the first team
  const { data: players } = usePlayers(career.id)
  // One of FM's template tactics, with the best XI from the first team
  const fromTemplate = useMutation({
    mutationFn: async (index: number) => {
      const t = templateTactic(
        FM_TEMPLATES[index],
        config.tacticalStyles,
        config.roles,
        config.fmCodes,
      )
      const squad = (players ?? []).filter((p) => p.in_squad && !p.extra.team)
      const ctx = {
        roles: config.roles,
        weights: config.roleWeights,
        fmCodes: config.fmCodes,
        foot,
      }
      const xi = bestXi(t.slots, squad, ctx, new Set())
      return saveTactic(career.id, null, {
        name: t.name,
        style: t.style,
        mentality: t.mentality,
        slots: t.slots.map((s, i) => ({ ...s, player: xi[i] })),
        instructions: { team: t.team },
      })
    },
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ['tactics'] })
      setSelected(t.id)
    },
  })
  const learnVersion = useLearnFileVersion()
  const [versionNote, setVersionNote] = useState<string | null>(null)
  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!/\.fmf$/i.test(file.name)) throw new Error('Choose an FM tactic file (.fmf).')
      const bytes = new Uint8Array(await file.arrayBuffer())
      const t = await readFmf(bytes, unzstd)
      setVersionNote(await learnVersion(bytes))
      const read = fromSave(t, config.roles, config.fmCodes)
      const squad = (players ?? []).filter((p) => p.in_squad && !p.extra.team)
      const ctx = {
        roles: config.roles,
        weights: config.roleWeights,
        fmCodes: config.fmCodes,
        foot,
      }
      const xi = bestXi(read.slots, squad, ctx, new Set())
      return saveTactic(career.id, null, {
        name: t.name || file.name.replace(/\.fmf$/i, ''),
        style: t.style,
        mentality: read.mentality,
        slots: read.slots.map((s, i) => ({ ...s, player: xi[i] })),
        instructions: { team: read.team ?? defaultTeamCodes(config.teamInstructions) },
      })
    },
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ['tactics'] })
      setSelected(t.id)
    },
  })

  if (isPending) return <p className="text-sm text-muted">Loading…</p>
  if (error)
    return (
      <>
        <PageHeader title="Tactics" />
        {isMissingTable(error) ? <DbUpdateNotice /> : <Placeholder>{error.message}</Placeholder>}
      </>
    )
  const current = tactics.find((t) => t.id === selected) ?? tactics[0]

  return (
    <>
      <PageHeader
        title="Tactics"
        info="Your tactics from the save, with roles and your preferred XI"
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <MobileOptions id="tactics" label={current ? `Tactic: ${current.name}` : 'Tactics'}>
          {tactics.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelected(t.id)}
              className={clsx(
                'min-h-11 rounded-full border px-4 text-sm',
                t.id === current?.id
                  ? 'border-accent bg-accent/15 font-semibold text-accent'
                  : 'border-border hover:bg-surface-2',
              )}
            >
              {t.name}
            </button>
          ))}
          <Button variant="ghost" onClick={() => create.mutate()} disabled={create.isPending}>
            <Plus className="size-4" aria-hidden /> New tactic
          </Button>
          <Link
            to="/tactics/assistant"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-accent px-3 text-sm font-semibold text-accent hover:bg-accent/10"
          >
            <Wand2 className="size-4" aria-hidden /> Build with assistant
          </Link>
          <select
            aria-label="New tactic from an FM template"
            value=""
            disabled={fromTemplate.isPending}
            onChange={(e) => e.target.value && fromTemplate.mutate(Number(e.target.value))}
            className="min-h-11 max-w-full rounded-lg border border-border bg-surface-2 px-3 text-sm font-semibold"
          >
            <option value="">{fromTemplate.isPending ? 'Creating…' : 'From FM template…'}</option>
            {config.tacticalStyles
              .filter((st) => FM_TEMPLATES.some((t) => t.style === st.code))
              .map((st) => (
                <optgroup key={st.code} label={st.name}>
                  {FM_TEMPLATES.map((t, i) =>
                    t.style === st.code ? (
                      <option key={i} value={i}>
                        {st.name}: {t.label}
                      </option>
                    ) : null,
                  )}
                </optgroup>
              ))}
          </select>
          <label
            className={clsx(
              'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-surface-2',
              upload.isPending && 'pointer-events-none opacity-50',
            )}
          >
            <Upload className="size-4" aria-hidden />
            {upload.isPending ? 'Reading…' : 'Upload FM tactic (.fmf)'}
            <input
              type="file"
              accept=".fmf"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) upload.mutate(f)
              }}
            />
          </label>
        </MobileOptions>
        <ErrorText error={upload.error ?? fromTemplate.error} />
        {versionNote && (
          <p className="w-full rounded-lg border border-sky-400/50 bg-sky-400/10 p-2 text-sm text-sky-200">
            {versionNote}
          </p>
        )}
        <ErrorText error={create.error} />
      </div>
      {current ? (
        <TacticEditor key={current.id + current.updated_at} tactic={current} />
      ) : (
        <Placeholder action={<ImportButton />}>
          Import your save to bring in your tactics, or start one with the buttons above.
        </Placeholder>
      )}
    </>
  )
}
