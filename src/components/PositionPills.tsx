import { clsx } from 'clsx'
import { positionTone } from './positionTone'

/** A player's positions as small pills, one colour per line of the pitch. */
export function PositionPills({ text, className }: { text: string | null; className?: string }) {
  if (!text) return <span className="text-muted">–</span>
  // "D/WB/M (L)" style text stays as one pill; comma lists split
  const parts = text.split(/,\s*/).filter(Boolean)
  return (
    <span className={clsx('inline-flex flex-wrap gap-1', className)}>
      {parts.map((p) => (
        <span
          key={p}
          className={clsx(
            'rounded-md px-1.5 py-px text-[11px] font-semibold whitespace-nowrap',
            positionTone(p).pill,
          )}
        >
          {p}
        </span>
      ))}
    </span>
  )
}
