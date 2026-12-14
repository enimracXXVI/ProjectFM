import { clsx } from 'clsx'
import { KEY_SWATCH, PREFERRED_SWATCH } from '../../lib/roleMarks'
import { useMemo, useState } from 'react'
import { scoreTextColor } from '../../lib/attributes'
import { useConfig } from '../../lib/config'
import { allRoleFits } from '../../lib/roleFit'
import { PickList, type PickOption } from '../PickList'
import { Segmented } from '../filters/FilterBar'
import { RoleAbout } from '../RoleAbout'
import { type ProfileData, heading } from './shared'

type PhaseFilter = 'all' | 'ip' | 'oop'
const PHASES = [
  ['all', 'Both'],
  ['ip', 'In possession'],
  ['oop', 'Out of possession'],
] as const

/**
 * Pick a role: its key and preferred attributes light up, the rest dim. The list is
 * searchable, split by his positions and the others, best fit first, and can show one
 * phase only; FM's description and tags of the picked role show underneath.
 */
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
  const [phase, setPhase] = useState<PhaseFilter>('all')
  const fits = useMemo(
    () => allRoleFits(data.attributes, data.positions, roles, roleWeights),
    [data.attributes, data.positions, roles, roleWeights],
  )
  const phaseText = (p: string) => (p === 'ip' ? 'in possession' : 'out of possession')
  const fit = fits.find((f) => f.role.id === value)
  const options: PickOption[] = useMemo(
    () =>
      [true, false].flatMap((natural) =>
        fits
          .filter((f) => f.natural === natural && (phase === 'all' || f.role.phase === phase))
          .map((f) => ({
            value: f.role.id,
            label: phase === 'all' ? `${f.role.name} (${phaseText(f.role.phase)})` : f.role.name,
            group: natural ? 'His positions' : 'Other positions',
            extra: (
              <span
                className={clsx(
                  'font-semibold tabular-nums',
                  f.score !== null && scoreTextColor(f.score),
                )}
              >
                {f.score ?? '–'}
              </span>
            ),
          })),
      ),
    [fits, phase],
  )
  // The picked role stays nameable on the button even when the phase switch hides it
  const shown =
    fit && !options.some((o) => o.value === fit.role.id)
      ? [
          ...options,
          {
            value: fit.role.id,
            label: `${fit.role.name} (${phaseText(fit.role.phase)})`,
            group: 'Picked',
          },
        ]
      : options
  return (
    <section className="grid gap-1.5">
      <h2 className={heading}>Highlight a role</h2>
      <PickList
        value={value}
        options={shown}
        placeholder="Pick a role"
        onChange={onChange}
        toolbar={
          <div className="grid">
            <Segmented value={phase} options={PHASES} onChange={setPhase} label="Phase" />
          </div>
        }
      />
      {fit && (
        <div className="grid gap-2">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span
              className={clsx('font-semibold', fit.score !== null && scoreTextColor(fit.score))}
            >
              Fit {fit.score ?? '–'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className={clsx('size-2.5 rounded-sm', KEY_SWATCH)} /> Key
            </span>
            <span className="inline-flex items-center gap-1">
              <span className={clsx('size-2.5 rounded-sm', PREFERRED_SWATCH)} /> Preferred
            </span>
          </p>
          {(fit.role.about || !!fit.role.tags?.length) && <RoleAbout role={fit.role} full />}
        </div>
      )}
    </section>
  )
}
