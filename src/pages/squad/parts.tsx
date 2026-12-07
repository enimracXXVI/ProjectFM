import { clsx } from 'clsx'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Tooltip } from '../../components/Tooltip'
import { scoreTextColor } from '../../lib/attributes'
import { scoreColor } from '../../lib/roleFit'
import { type SortKey } from './columns'

export function ScoreCell({ score, label }: { score: number | null; label?: string }) {
  if (score === null) return <span className="text-muted">–</span>
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
        <span
          className={clsx('block h-full rounded-full', scoreColor(score))}
          style={{ width: `${score}%` }}
        />
      </span>
      <span className={clsx('w-7 font-semibold tabular-nums', scoreTextColor(score))}>{score}</span>
      {label && <span className="text-muted">{label}</span>}
    </span>
  )
}

export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (v: T) => void
  options: [T, string][]
}) {
  return (
    <div
      className="flex max-w-full overflow-x-auto rounded-lg border border-border p-0.5"
      role="group"
      aria-label={label}
    >
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={clsx(
            'min-h-10 rounded-md px-3 text-sm',
            value === v ? 'bg-surface-2 text-text' : 'text-muted hover:text-text',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function SortHeader({
  col,
  label,
  title,
  info,
  sorts,
  onSort,
  sticky,
  compact,
  separator,
  showTitleOnly,
}: {
  col: string
  label: string
  title?: string
  info?: string
  sorts: SortKey[]
  onSort: (col: string, shift?: boolean) => void
  sticky?: boolean
  compact?: boolean
  separator?: boolean
  /** Show the tooltip even without a description (title only) when it adds information. */
  showTitleOnly?: boolean
}) {
  const index = sorts.findIndex((k) => k.col === col)
  const key = sorts[index]
  const Icon = key?.asc ? ChevronUp : ChevronDown
  const button = (
    <button
      type="button"
      aria-label={title ?? label}
      onClick={(e) => onSort(col, e.shiftKey)}
      className={clsx(
        'inline-flex min-h-10 touch-manipulation items-center gap-0.5 whitespace-nowrap uppercase select-none',
        key && 'text-text',
      )}
    >
      {label}
      {key && <Icon className="size-3.5" aria-hidden />}
      {key && sorts.length > 1 && <span className="text-[10px] tabular-nums">{index + 1}</span>}
    </button>
  )
  return (
    <th
      className={clsx(
        sticky && 'sticky left-0 z-[1] bg-surface-2 shadow-[inset_-1px_0_0_var(--color-border)]',
        compact ? 'px-1.5 text-center' : sticky ? 'px-2 md:px-4' : 'px-4',
        separator && 'border-l-2 border-border',
      )}
      aria-sort={index === 0 ? (key.asc ? 'ascending' : 'descending') : 'none'}
    >
      {info || (showTitleOnly && title && title !== label) ? (
        <Tooltip title={title} text={info}>
          {button}
        </Tooltip>
      ) : (
        button
      )}
    </th>
  )
}
