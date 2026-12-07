import { TextInput } from '../../components/TextInput'
import { Copy, Download, Save as SaveIcon, Trash2, Undo2 } from 'lucide-react'
import { Button, ErrorText } from '../../components/form'
import { FmAboutLine } from '../../components/FmAboutBox'
import { FORMATIONS } from '../../tactics/positions'
import { field, Section } from './parts'
import { StyleInfo, ComplexityInfo } from './StyleInfo'

/** Which sections of the tactic page are open, kept in this browser. */

import type { TacticEditorState } from './useTacticEditor'

export function TacticSection({ s }: { s: TacticEditorState }) {
  const {
    config,
    confirm,
    form,
    setForm,
    phase,
    dirty,
    team,
    style,
    cleanSlate,
    styleNow,
    pickStyle,
    save,
    problems,
    download,
    remove,
    copy,
    formation,
    applyFormation,
    open,
    setOpen,
    tactic,
  } = s
  return (
    <Section
      title={`Tactic · ${form.name}`}
      open={open.tactic}
      onToggle={() => setOpen({ ...open, tactic: !open.tactic })}
    >
      <div className="grid items-start gap-2 sm:grid-cols-2">
        <TextInput
          aria-label="Name"
          placeholder="Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={field}
          title={
            tactic.save_index !== null
              ? 'From your save: every import brings in its shape, roles and instructions as they are in FM. Your preferred XI, replacements and notes stay.'
              : undefined
          }
        />
        <ComplexityInfo slots={form.slots} team={team} />
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="grid min-w-0 gap-0.5 text-xs">
          <span className="text-muted">Style</span>
          <select
            value={style?.code ?? (form.style ? '' : 'NULL')}
            onChange={(e) => pickStyle(e.target.value)}
            className={field}
          >
            {/* A style name from a file that is none of FM's styles */}
            {form.style && !style && <option value="">{form.style}</option>}
            {config.tacticalStyles.map((x) => (
              <option key={x.code + x.name} value={x.code}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-0.5 text-xs">
          <span className="text-muted">Mentality</span>
          <select
            value={form.mentality ?? ''}
            onChange={(e) => setForm({ ...form, mentality: e.target.value || null })}
            className={field}
          >
            <option value="">Pick a mentality…</option>
            {form.mentality && !config.fmCodes.mentalities.includes(form.mentality) && (
              <option value={form.mentality}>{form.mentality}</option>
            )}
            {config.fmCodes.mentalities.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-0.5 text-xs">
          <span className="text-muted">
            Formation {phase === 'ip' ? 'in possession' : 'out of possession'}
          </span>
          <select
            value={formation}
            onChange={(e) => e.target.value && applyFormation(e.target.value)}
            className={field}
          >
            <option value="">{formation ? 'Custom' : 'Pick a formation…'}</option>
            {Object.keys(FORMATIONS).map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
      </div>
      {form.mentality && <FmAboutLine about={config.fmCodes.mentalityTexts[form.mentality]} />}
      {style ? (
        <StyleInfo style={style} current={styleNow} slots={form.slots} />
      ) : (
        !form.style &&
        cleanSlate && <StyleInfo style={cleanSlate} current={cleanSlate.name} slots={form.slots} />
      )}
      <textarea
        aria-label="Notes"
        placeholder="Notes"
        value={form.notes ?? ''}
        onChange={(e) => setForm({ ...form, notes: e.target.value })}
        rows={Math.min(6, Math.max(1, (form.notes ?? '').split('\n').length))}
        className="min-h-11 rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-base md:text-sm"
      />
      {/* Same-size buttons; on phones Delete lines up under Copy */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        <Button className="px-2" onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
          <SaveIcon className="size-4" aria-hidden /> {save.isPending ? 'Saving…' : 'Save'}
        </Button>
        <Button
          variant="ghost"
          className="px-2"
          onClick={download}
          disabled={problems.length > 0}
          title="Export to FM (.fmf): save the file in FM's tactics folder, then in FM choose Load Tactic"
        >
          <Download className="size-4" aria-hidden /> Export
        </Button>
        <Button
          variant="ghost"
          className="px-2"
          onClick={() => copy.mutate()}
          disabled={copy.isPending}
          title="Copy tactic"
        >
          <Copy className="size-4" aria-hidden /> {copy.isPending ? 'Copying…' : 'Copy'}
        </Button>
        <Button
          variant="ghost"
          className="px-2"
          onClick={() => setForm(tactic)}
          disabled={!dirty}
          title="Undo changes since the last save"
        >
          <Undo2 className="size-4" aria-hidden /> Undo
        </Button>
        <Button
          variant="danger"
          className="col-start-3 px-2 sm:col-start-auto"
          onClick={async () => {
            if (
              await confirm({
                title: `Delete ${tactic.name}?`,
                message:
                  tactic.save_index !== null
                    ? 'It comes back with your next save import (without your roles and notes).'
                    : undefined,
                confirmLabel: 'Delete',
                danger: true,
              })
            )
              remove.mutate()
          }}
        >
          <Trash2 className="size-4" aria-hidden /> Delete
        </Button>
      </div>
      <ErrorText error={save.error ?? remove.error ?? copy.error} />
      {problems.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-amber-300">
          <li className="-ml-5 list-none font-semibold">Export needs:</li>
          {problems.slice(0, 6).map((p) => (
            <li key={p}>{p}</li>
          ))}
          {problems.length > 6 && <li>and {problems.length - 6} more</li>}
        </ul>
      )}
    </Section>
  )
}
