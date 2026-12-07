import { clsx } from 'clsx'
import { ChevronDown, X } from 'lucide-react'
import { type ReactNode } from 'react'
import { Card } from '../../components/ui'
import { scoreTextColor } from '../../lib/attributes'

export const field =
  'min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm'

/**
 * A drop-down with a clear (×) button inside the box, shown while something is picked.
 */
export function ClearableSelect({
  value,
  onChange,
  label,
  className,
  children,
}: {
  value: string
  onChange: (v: string | null) => void
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={clsx('relative min-w-0', className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value || null)}
        className={clsx(field, value && 'pr-16')}
      >
        {children}
      </select>
      {value && (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()}`}
          title="Clear"
          onClick={() => onChange(null)}
          className="absolute top-1/2 right-8 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-bg/60 hover:text-text"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  )
}

/** A score in a corner of the pitch. */
export function PitchScore({
  label,
  value,
  className,
}: {
  label: string
  value: number | null
  className: string
}) {
  return (
    <div
      className={clsx(
        'absolute rounded-md bg-surface/90 px-1.5 py-0.5 text-center leading-tight shadow',
        className,
      )}
    >
      <span className="block text-[9px] text-muted">{label}</span>
      <span
        className={clsx(
          'block text-sm font-bold tabular-nums',
          value !== null && scoreTextColor(value),
        )}
      >
        {value ?? '–'}
      </span>
    </div>
  )
}

/**
 * A card that folds on phones (tap its title) and is always open on larger screens.
 */
export function Section({
  title,
  aside,
  open,
  onToggle,
  className,
  children,
}: {
  title: string
  aside?: ReactNode
  open: boolean
  onToggle: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <Card className={clsx('grid gap-3', className)}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left"
        >
          <ChevronDown
            className={clsx(
              'size-4 shrink-0 text-muted transition-transform',
              !open && '-rotate-90',
            )}
            aria-hidden
          />
          <h2 className="truncate font-semibold">{title}</h2>
        </button>
        {aside}
      </div>
      {open && <div className="grid min-w-0 gap-3">{children}</div>}
    </Card>
  )
}
