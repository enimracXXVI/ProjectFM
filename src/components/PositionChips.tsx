import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import { useAddClick } from '../lib/addClick'

/** A chip button, on or off (Squad and World position filters, toggles beside them). */
export function Chip({
  on,
  onClick,
  title,
  className,
  children,
}: {
  on: boolean
  onClick: (shift: boolean) => void
  title?: string
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={title}
      onClick={(e) => onClick(e.shiftKey)}
      className={clsx(
        'min-h-9 min-w-10 touch-manipulation rounded-lg border px-2 text-xs font-semibold select-none',
        on
          ? 'border-accent bg-accent text-bg'
          : 'border-border bg-surface text-muted hover:bg-surface-2',
        className,
      )}
    >
      {children}
    </button>
  )
}

/**
 * Position filter: All, then each position (Settings > Sort orders). Click: only that one;
 * Shift+click or double tap: add or remove it. None picked means all.
 */
export function PositionChips({
  codes,
  value,
  onChange,
  children,
  className,
  labels,
  label = 'Positions',
  allLabel = 'All',
}: {
  codes: string[]
  /** Text of each chip (default: the code). */
  labels?: Record<string, string>
  /** Name of the group (screen readers, tooltip). */
  label?: string
  allLabel?: string
  value: string[]
  onChange: (next: string[]) => void
  /** More chips at the end of the row (right aligned with ml-auto). */
  children?: ReactNode
  className?: string
}) {
  const pick = useAddClick()
  const toggle = (code: string, shift: boolean) =>
    onChange(
      pick(
        `pos:${code}`,
        shift,
        value,
        (base) => (base.length === 1 && base[0] === code ? [] : [code]),
        (base) => (base.includes(code) ? base.filter((x) => x !== code) : [...base, code]),
      ),
    )
  return (
    <div
      role="group"
      aria-label={label}
      title={`Click: only this one. Shift+click or double tap: add or remove it.`}
      className={clsx('flex flex-wrap gap-1', className)}
    >
      <Chip on={!value.length} onClick={() => onChange([])}>
        {allLabel}
      </Chip>
      {codes.map((c) => (
        <Chip key={c} on={value.includes(c)} onClick={(shift) => toggle(c, shift)}>
          {labels?.[c] ?? c}
        </Chip>
      ))}
      {children}
    </div>
  )
}
