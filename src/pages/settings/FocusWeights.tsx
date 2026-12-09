import { useState } from 'react'
import { SettingsShell } from '../../components/SettingsShell'
import { useConfig } from '../../lib/config'
import { useSaveConfig } from '../../lib/useSaveConfig'
import type { FocusWeights } from '../../training/focus'

const FIELDS: [keyof FocusWeights, string, string][] = [
  ['key', 'Key attributes', 'Weight of a role’s key attributes'],
  ['preferred', 'Preferred attributes', 'Weight of a role’s preferred attributes'],
  ['oop', 'OOP role', 'Share of those weights the OOP role gets (1 = same as IP)'],
]

/** How the training focus suggestion weighs the IP and OOP roles' attributes. */
export function FocusWeightsSettings() {
  const config = useConfig()
  const { save, reset } = useSaveConfig('focusWeights')
  const stored = config.focusWeights
  const [form, setForm] = useState<Record<keyof FocusWeights, string>>(() => text(stored))
  const [prev, setPrev] = useState(JSON.stringify(stored))
  if (prev !== JSON.stringify(stored)) {
    setPrev(JSON.stringify(stored))
    setForm(text(stored))
  }
  const num = (k: keyof FocusWeights) => Number(form[k].replace(',', '.'))
  const parsed: FocusWeights = { key: num('key'), preferred: num('preferred'), oop: num('oop') }
  const valid = FIELDS.every(([k]) => form[k].trim() !== '' && parsed[k] >= 0)
  return (
    <SettingsShell
      title="Focus suggestion"
      subtitle="Which focus? ranks each focus by how much room to grow (20 minus his value) the IP and OOP role attributes it trains have, times these weights."
      dirty={valid && JSON.stringify(parsed) !== prev}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => save.mutate(parsed)}
      onReset={() => reset.mutate()}
    >
      <div className="grid gap-3">
        {FIELDS.map(([k, label, hint]) => (
          <label key={k} className="flex items-center justify-between gap-3">
            <span className="grid">
              <span className="text-sm font-semibold">{label}</span>
              <span className="text-xs text-muted">{hint}</span>
            </span>
            <input
              inputMode="decimal"
              value={form[k]}
              onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              className="min-h-11 w-20 shrink-0 rounded-lg border border-border bg-surface-2 px-3 text-right text-base tabular-nums md:text-sm"
            />
          </label>
        ))}
      </div>
    </SettingsShell>
  )
}

const text = (w: FocusWeights) =>
  Object.fromEntries(FIELDS.map(([k]) => [k, String(w[k])])) as Record<keyof FocusWeights, string>
