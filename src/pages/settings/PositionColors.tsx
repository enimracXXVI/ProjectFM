import { InfoTip } from '../../components/ChartFrame'
import { PositionPills } from '../../components/PositionPills'
import {
  DEFAULT_POSITION_COLORS,
  POSITION_LINES,
  positionVars,
  type PositionColors,
} from '../../components/positionTone'
import { useState } from 'react'
import { useConfig } from '../../lib/config'
import { useSaveConfig } from '../../lib/useSaveConfig'

/** Box and text colour of each line's positions, with a preview. */
export function PositionColorsEditor() {
  const { positionColors } = useConfig()
  const { save, reset } = useSaveConfig('positionColors')
  const [form, setForm] = useState<PositionColors>(positionColors)
  const [prev, setPrev] = useState(JSON.stringify(positionColors))
  if (prev !== JSON.stringify(positionColors)) {
    setPrev(JSON.stringify(positionColors))
    setForm(positionColors)
  }
  const dirty = JSON.stringify(form) !== prev
  const set = (k: keyof PositionColors, part: 'box' | 'text', v: string) =>
    setForm({ ...form, [k]: { ...form[k], [part]: v } })
  return (
    <section className="mb-6 grid gap-3 card p-4">
      <h2 className="flex items-center gap-1 font-semibold">
        Position colours
        <InfoTip
          text={
            <>
              The box and text colour of positions on the tactic pitch and in players&apos; position
              lists, one per line of the pitch. The defaults are FM&apos;s own colours from its
              tactic screen; FM&apos;s wing-back colour is not checked yet, so it starts as the
              defenders&apos; colour.
            </>
          }
        />
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" style={positionVars(form)}>
        {POSITION_LINES.map(([k, label, sample]) => (
          <li
            key={k}
            className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-surface-2/40 p-2"
          >
            <PositionPills text={sample} className="w-16 shrink-0 justify-center" />
            <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
            {(['box', 'text'] as const).map((part) => (
              <label key={part} className="grid justify-items-center text-[10px] text-muted">
                <input
                  type="color"
                  aria-label={`${label} ${part} colour`}
                  value={form[k][part]}
                  onChange={(e) => set(k, part, e.target.value)}
                  className="size-9 cursor-pointer rounded border border-border bg-transparent"
                />
                {part === 'box' ? 'Box' : 'Text'}
              </label>
            ))}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!dirty || save.isPending}
          onClick={() => save.mutate(form)}
          className="min-h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-black disabled:opacity-40"
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={() => {
            setForm(DEFAULT_POSITION_COLORS)
            reset.mutate()
          }}
          className="min-h-10 rounded-lg border border-border px-4 text-sm"
        >
          FM&apos;s colours
        </button>
        {save.isSuccess && !dirty && <span className="self-center text-sm text-accent">Saved</span>}
      </div>
    </section>
  )
}
