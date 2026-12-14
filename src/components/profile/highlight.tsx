import { clsx } from 'clsx'
import { X } from 'lucide-react'
import { KEY_SWATCH, PREFERRED_SWATCH } from '../../lib/roleMarks'
import { useMemo } from 'react'
import { scoreTextColor } from '../../lib/attributes'
import { useConfig } from '../../lib/config'
import { allRoleFits } from '../../lib/roleFit'
import { RoleAbout } from '../RoleAbout'
import { type ProfileData, heading } from './shared'

/**
 * The role picked on the pitch pop-up: its fit, the key / preferred legend of the lit-up
 * attributes, and FM's description and tags. Nothing picked: how to pick one.
 */
export function PickedRole({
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
  const fit = fits.find((f) => f.role.id === value)
  return (
    <section className="grid gap-1.5">
      <h2 className={heading}>Highlighted role</h2>
      {!fit ? (
        <p className="text-xs text-muted">
          <span className="hidden lg:inline">Tap a position on the pitch above</span>
          <span className="lg:hidden">Tap the small pitch at the top</span>, then pick a role: its
          attributes light up and its description shows here.
        </p>
      ) : (
        <div className="grid gap-2">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">{fit.role.name}</span>{' '}
              <span className="text-xs text-muted">
                {fit.role.phase === 'ip' ? 'in possession' : 'out of possession'}
              </span>
            </p>
            <button
              type="button"
              aria-label="Clear the highlighted role"
              onClick={() => onChange('')}
              className="-m-2 grid size-9 shrink-0 place-items-center text-muted hover:text-text"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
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
