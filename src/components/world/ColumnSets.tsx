import { useState } from 'react'
import { useConfig } from '../../lib/config'
import { useSaveConfig } from '../../lib/useSaveConfig'
import { TextInput } from '../TextInput'

/** Saved column sets for World's table: apply one, save the current columns, delete one. */
export function ColumnSets({
  cols,
  onApply,
}: {
  cols: string[]
  onApply: (cols: string[]) => void
}) {
  const { columnSets } = useConfig()
  const { save } = useSaveConfig('columnSets')
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const current = columnSets.find((s) => s.cols.join('|') === cols.join('|'))
  const field = 'min-h-11 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm'
  return (
    <div className="flex flex-wrap items-center gap-2">
      {columnSets.length > 0 && (
        <select
          aria-label="Column set"
          value={current?.name ?? ''}
          onChange={(e) => {
            const set = columnSets.find((s) => s.name === e.target.value)
            if (set) onApply(set.cols)
          }}
          className={field}
        >
          <option value="">Column sets…</option>
          {columnSets.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
      )}
      {naming ? (
        <>
          <TextInput
            autoFocus
            aria-label="Name of the column set"
            placeholder="e.g. Winger shortlist"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`${field} w-56`}
          />
          <button
            type="button"
            disabled={!name.trim() || save.isPending}
            onClick={() => {
              const rest = columnSets.filter((s) => s.name !== name.trim())
              save.mutate([...rest, { name: name.trim(), cols }], {
                onSuccess: () => (setNaming(false), setName('')),
              })
            }}
            className="min-h-11 rounded-lg bg-accent px-3 text-sm font-semibold text-bg disabled:opacity-50"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setNaming(false)}
            className="min-h-11 rounded-lg px-3 text-sm text-muted hover:text-text"
          >
            Cancel
          </button>
        </>
      ) : (
        cols.length > 0 &&
        !current && (
          <button
            type="button"
            onClick={() => setNaming(true)}
            className="min-h-11 rounded-lg border border-border px-3 text-sm hover:bg-surface-2"
          >
            Save columns as a set
          </button>
        )
      )}
      {current && !naming && (
        <button
          type="button"
          onClick={() => save.mutate(columnSets.filter((s) => s !== current))}
          className="min-h-11 rounded-lg px-3 text-sm text-muted hover:text-red-400"
        >
          Delete “{current.name}”
        </button>
      )}
    </div>
  )
}
