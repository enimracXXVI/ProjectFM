import { clsx } from 'clsx'
import { KEY_SWATCH, PREFERRED_SWATCH } from '../../lib/roleMarks'
import { useMemo } from 'react'
import { scoreTextColor } from '../../lib/attributes'
import { useConfig } from '../../lib/config'
import { allRoleFits } from '../../lib/roleFit'
import { type ProfileData, heading } from './shared'

/** Pick a role: its key and preferred attributes light up, the rest dim. */
export function RolePicker({
  data,
  value,
  onChange,
}: {
  data: ProfileData
  value: string
  onChange: (id: string) => void
}) {
  const { roles, roleWeights } = useConfig()
  const fits = useMemo(
    () => allRoleFits(data.attributes, data.positions, roles, roleWeights),
    [data.attributes, data.positions, roles, roleWeights],
  )
  const phase = (p: string) => (p === 'ip' ? 'in possession' : 'out of possession')
  const fit = fits.find((f) => f.role.id === value)
  return (
    <section className="grid gap-1.5">
      <h2 className={heading}>Highlight a role</h2>
      <select
        aria-label="Highlight a role"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-10 w-full min-w-0 rounded-lg border border-border bg-surface-2 px-2 text-sm"
      >
        <option value="">None</option>
        {[true, false].map((natural) => (
          <optgroup key={String(natural)} label={natural ? 'His positions' : 'Other positions'}>
            {fits
              .filter((f) => f.natural === natural)
              .map((f) => (
                <option key={f.role.id} value={f.role.id}>
                  {f.role.name} ({phase(f.role.phase)}) · {f.score ?? '–'}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      {fit && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className={clsx('font-semibold', fit.score !== null && scoreTextColor(fit.score))}>
            Fit {fit.score ?? '–'}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className={clsx('size-2.5 rounded-sm', KEY_SWATCH)} /> Key
          </span>
          <span className="inline-flex items-center gap-1">
            <span className={clsx('size-2.5 rounded-sm', PREFERRED_SWATCH)} /> Preferred
          </span>
        </p>
      )}
    </section>
  )
}
