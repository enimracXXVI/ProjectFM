import { TextInput } from '../../components/TextInput'
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { HIDDEN_NAMES } from '../../data/attributeInfo'
import { clsx } from 'clsx'
import { useState } from 'react'
import { SettingsShell } from '../../components/SettingsShell'
import { useConfig } from '../../lib/config'
import { useSaveConfig } from '../../lib/useSaveConfig'
import { FOCUS_WHO, type FocusWho, type TrainingFocus } from '../../training/focus'

const input =
  'min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm'
const iconBtn =
  'grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30'

/** FM's individual training focuses: names, FM's order, who gets them, what they train. */
export function TrainingFocusesSettings() {
  const config = useConfig()
  const { save, reset } = useSaveConfig('trainingFocuses')
  const stored = config.trainingFocuses
  const [form, setForm] = useState(stored)
  const [prev, setPrev] = useState(JSON.stringify(stored))
  if (prev !== JSON.stringify(stored)) {
    setPrev(JSON.stringify(stored))
    setForm(stored)
  }
  const [open, setOpen] = useState<number | null>(null)
  const update = (i: number, patch: Partial<TrainingFocus>) =>
    setForm(form.map((f, j) => (j === i ? { ...f, ...patch } : f)))
  const move = (i: number, by: number) => {
    const k = i + by
    if (k < 0 || k >= form.length) return
    const n = [...form]
    ;[n[i], n[k]] = [n[k], n[i]]
    setForm(n)
    setOpen(k)
  }
  // Training works on attributes, not on hidden values
  const attributes = Object.keys(config.attributes).filter((a) => !HIDDEN_NAMES.has(a))
  const whoLabel = (w: FocusWho) => FOCUS_WHO.find(([x]) => x === w)?.[1] ?? w

  return (
    <SettingsShell
      title="Training focuses"
      subtitle="FM's individual training focuses in FM's order, who FM offers each to, and the attributes it works on. Change them after a game update or for a new FM."
      dirty={JSON.stringify(form) !== prev}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() =>
        save.mutate(form.filter((f) => f.name.trim()).map((f) => ({ ...f, name: f.name.trim() })))
      }
      onReset={() => reset.mutate()}
    >
      <ul className="grid gap-2">
        {form.map((f, i) => (
          <li key={i} className="rounded-lg border border-border">
            <button
              type="button"
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
              className="flex min-h-11 w-full items-center gap-2 px-2 text-left"
            >
              <ChevronDown
                className={clsx(
                  'size-4 shrink-0 text-muted transition-transform',
                  open !== i && '-rotate-90',
                )}
                aria-hidden
              />
              <span className="shrink-0 text-sm font-semibold">{f.name || 'New focus'}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted">
                {f.attributes.map((a) => config.attributes[a]?.label ?? a).join(', ') ||
                  'no attributes set'}
              </span>
              {f.who !== 'all' && (
                <span className="hidden shrink-0 text-xs text-muted sm:block">
                  {whoLabel(f.who)}
                </span>
              )}
            </button>
            {open === i && (
              <div className="grid gap-2 border-t border-border p-2">
                <div className="flex items-end gap-1">
                  <label className="grid min-w-0 flex-1 gap-1 text-xs text-muted">
                    Name
                    <TextInput
                      value={f.name}
                      onChange={(e) => update(i, { name: e.target.value })}
                      className={input}
                    />
                  </label>
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label="Move up"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ChevronUp className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label="Move down"
                    disabled={i === form.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ChevronDown className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => {
                      setForm(form.filter((_, j) => j !== i))
                      setOpen(null)
                    }}
                    className={`${iconBtn} hover:text-red-400`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
                <label className="grid gap-1 text-xs text-muted">
                  FM offers it to
                  <select
                    value={f.who}
                    onChange={(e) => update(i, { who: e.target.value as FocusWho })}
                    className={input}
                  >
                    {FOCUS_WHO.map(([w, label]) => (
                      <option key={w} value={w}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <fieldset className="grid gap-1">
                  <legend className="mb-1 text-xs text-muted">Attributes it trains</legend>
                  <div className="flex flex-wrap gap-1">
                    {[...new Set([...attributes, ...f.attributes])].map((a) => {
                      const on = f.attributes.includes(a)
                      return (
                        <button
                          key={a}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            update(i, {
                              attributes: on
                                ? f.attributes.filter((x) => x !== a)
                                : [...f.attributes, a],
                            })
                          }
                          className={clsx(
                            'min-h-9 rounded-full border px-3 text-xs',
                            on
                              ? 'border-accent bg-accent/15 font-semibold text-accent'
                              : 'border-border text-muted hover:bg-surface-2',
                          )}
                        >
                          {config.attributes[a]?.label ?? a}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              </div>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          setForm([...form, { code: 0, name: '', who: 'all', attributes: [] }])
          setOpen(form.length)
        }}
        className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent"
      >
        <Plus className="size-4" aria-hidden /> Add focus
      </button>
    </SettingsShell>
  )
}
