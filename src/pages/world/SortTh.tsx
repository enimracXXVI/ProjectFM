import { clsx } from 'clsx'
import { ChevronUp } from 'lucide-react'

export function SortTh({
  label,
  icon,
  onClick,
  className,
}: {
  label: string
  icon: { Icon: typeof ChevronUp; order: number | null } | null
  /** Shift held (Shift+click adds the column as the next sort). */
  onClick: (shift: boolean) => void
  className?: string
}) {
  return (
    <th className={clsx('px-3', className)}>
      <button
        type="button"
        onClick={(e) => onClick(e.shiftKey)}
        title="Click to sort; Shift+click or double tap to sort by it next"
        className={clsx(
          'inline-flex min-h-10 touch-manipulation items-center gap-0.5 uppercase select-none',
          icon && 'text-text',
        )}
      >
        {label}
        {icon && <icon.Icon className="size-3.5" aria-hidden />}
        {icon?.order && <span className="text-[10px] tabular-nums">{icon.order}</span>}
      </button>
    </th>
  )
}
