import { TextInput } from '../../components/TextInput'
import { clsx } from 'clsx'
import { ArrowDown, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { PickList } from '../../components/PickList'
import { SettingsSection } from '../../components/SettingsSection'
import { SettingsShell } from '../../components/SettingsShell'
import { useConfig } from '../../lib/config'
import { useSaveConfig } from '../../lib/useSaveConfig'
import type { StatProfile } from '../../world/profiles'
import { METRICS } from '../../world/stats'
import { profileGroup } from '../../world/benchmarks'

const input =
  'min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm'
const label = (key: string) => METRICS.find((m) => m.key === key)?.label ?? key

const TARGET_TEXT: Record<string, string> = {
  '': 'none, shown only',
  avg: 'above average',
  elite: 'elite',
}
const NEXT_TARGET: Record<string, 'avg' | 'elite' | undefined> = {
  '': 'avg',
  avg: 'elite',
  elite: undefined,
}

/** The figures behind each World stat profile, for roles and for positions. */
export function StatProfilesSettings() {
  const config = useConfig()
  const { save, reset } = useSaveConfig('statProfiles')
  const stored = config.statProfiles
  const [form, setForm] = useState<StatProfile[]>(stored)
  const [prev, setPrev] = useState(JSON.stringify(stored))
  if (prev !== JSON.stringify(stored)) {
    setPrev(JSON.stringify(stored))
    setForm(stored)
  }
  const update = (id: string, patch: Partial<StatProfile>) =>
    setForm(form.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  const add = (kind: StatProfile['kind']) =>
    setForm([
      ...form,
      { id: `own-${Date.now()}`, name: 'New profile', kind, positions: [], metrics: [] },
    ])

  const editor = (p: StatProfile) => (
    <li key={p.id} className="grid gap-2 card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <TextInput
          aria-label="Name"
          value={p.name}
          onChange={(e) => update(p.id, { name: e.target.value })}
          className={`${input} font-semibold sm:max-w-md`}
        />
        <TextInput
          aria-label={`Positions compared for ${p.name}`}
          title="FM positions of the players compared, separated by commas: GK, D (C), D (L), WB (R), DM, M (C), AM (L), ST (C)…"
          value={p.positions.join(', ')}
          onChange={(e) =>
            update(p.id, {
              positions: e.target.value
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean),
            })
          }
          className={`${input} sm:max-w-xs`}
        />
        <select
          aria-label={`Benchmark group for ${p.name}`}
          title="Position group whose average and elite lines this profile is measured against (Settings › Benchmarks)"
          value={p.group ?? ''}
          onChange={(e) => update(p.id, { group: e.target.value || undefined })}
          className={`${input} sm:max-w-56`}
        >
          <option value="">
            Lines:{' '}
            {profileGroup({ ...p, group: undefined }, config.benchmarks.groups)?.name ?? 'none'}{' '}
            (auto)
          </option>
          {config.benchmarks.groups.map((g) => (
            <option key={g.id} value={g.id}>
              Lines: {g.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label={`Delete ${p.name}`}
          onClick={() => setForm(form.filter((x) => x.id !== p.id))}
          className="ml-auto grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-red-400"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {p.metrics.map((mt, i) => (
          <li
            key={mt.key}
            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border pr-1 pl-3 text-sm"
          >
            {label(mt.key)}
            <button
              type="button"
              aria-pressed={!!mt.low}
              title={
                mt.low ? 'Lower is better (click to change)' : 'Higher is better (click to change)'
              }
              onClick={() =>
                update(p.id, {
                  metrics: p.metrics.map((x, j) => (j === i ? { ...x, low: !x.low } : x)),
                })
              }
              className={clsx(
                'grid size-7 place-items-center rounded-full',
                mt.low ? 'text-amber-400' : 'text-muted hover:text-text',
              )}
            >
              <ArrowDown className={clsx('size-3.5', !mt.low && 'rotate-180')} aria-hidden />
            </button>
            <button
              type="button"
              title={`Target: ${TARGET_TEXT[mt.target ?? '']} (click to change)`}
              onClick={() =>
                update(p.id, {
                  metrics: p.metrics.map((x, j) =>
                    j === i ? { ...x, target: NEXT_TARGET[x.target ?? ''] } : x,
                  ),
                })
              }
              className={clsx(
                'h-7 min-w-12 rounded-full px-2 text-[11px] font-semibold whitespace-nowrap uppercase',
                mt.target === 'elite'
                  ? 'bg-amber-400/20 text-amber-300'
                  : mt.target === 'avg'
                    ? 'bg-white/10 text-text'
                    : 'text-muted hover:text-text',
              )}
            >
              {mt.target === 'elite' ? 'Elite' : mt.target === 'avg' ? 'Avg' : 'No target'}
            </button>
            <button
              type="button"
              aria-label={`Remove ${label(mt.key)}`}
              onClick={() => update(p.id, { metrics: p.metrics.filter((_, j) => j !== i) })}
              className="grid size-7 place-items-center rounded-full text-muted hover:text-red-400"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </li>
        ))}
        <li className="w-56">
          <PickList
            value=""
            placeholder="Add a figure"
            onChange={(key) =>
              key &&
              !p.metrics.some((x) => x.key === key) &&
              update(p.id, { metrics: [...p.metrics, { key }] })
            }
            options={METRICS.map((x) => ({ value: x.key, label: x.label, group: x.group }))}
          />
        </li>
      </ul>
    </li>
  )

  return (
    <SettingsShell
      title="Stat profiles"
      subtitle="The figures that matter for each role and each position. In World, ranking by a profile compares every player who plays its positions (with enough minutes) and scores him 0–100: the average of his percentiles in these figures. The arrow marks figures where lower is better. Each figure can have a target (above average or elite): World can then list only the players who reach every target, and the pizzas show how far each value is from its line (Settings › Benchmarks)."
      dirty={JSON.stringify(form) !== prev}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => save.mutate(form.filter((p) => p.name.trim()))}
      onReset={() => reset.mutate()}
    >
      {(['role', 'position'] as const).map((kind) => (
        <SettingsSection
          key={kind}
          id={`stat-profiles/${kind}`}
          title={kind === 'role' ? 'Roles' : 'Positions'}
          aside={form.filter((p) => p.kind === kind).length}
          className="mb-4"
        >
          <ul className="grid gap-2">{form.filter((p) => p.kind === kind).map(editor)}</ul>
          <button
            type="button"
            onClick={() => add(kind)}
            className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent"
          >
            <Plus className="size-4" aria-hidden /> Add {kind === 'role' ? 'a role' : 'a position'}
          </button>
        </SettingsSection>
      ))}
    </SettingsShell>
  )
}
