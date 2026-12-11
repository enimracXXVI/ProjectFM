import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Tooltip } from './Tooltip'

/** The (i) next to a chart title: the long explanation, on hover, focus or long-press. */
export function InfoTip({ text, label = 'About this chart' }: { text: ReactNode; label?: string }) {
  return (
    <Tooltip content={text}>
      <button
        type="button"
        aria-label={label}
        className="inline-flex size-6 shrink-0 cursor-help items-center justify-center rounded-full text-muted hover:text-text"
      >
        <Info className="size-4" aria-hidden />
      </button>
    </Tooltip>
  )
}

/**
 * Every chart card in the app: one header line (title, (i), one control at most) and the
 * chart below. Cards side by side stretch to the same height.
 */
export function ChartCard({
  title,
  info,
  action,
  children,
  className,
  stretch = true,
}: {
  /** Left out when the control (e.g. the profile picker) already says what the chart shows. */
  title?: ReactNode
  info?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  /** Fill the height of its row (false: only as tall as the chart, e.g. in a side panel). */
  stretch?: boolean
}) {
  return (
    <figure
      className={'flex min-w-0 flex-col card p-3 ' + (stretch ? 'h-full ' : '') + (className ?? '')}
    >
      <figcaption className="mb-1 flex min-h-10 items-center justify-between gap-2 text-sm font-semibold">
        {title ? (
          <>
            <span className="flex min-w-0 items-center gap-1">
              <span className="truncate">{title}</span>
              {info && <InfoTip text={info} />}
            </span>
            {action && <span className="min-w-0 shrink">{action}</span>}
          </>
        ) : (
          <>
            {action && <span className="min-w-0 flex-1">{action}</span>}
            {info && <InfoTip text={info} />}
          </>
        )}
      </figcaption>
      {children}
    </figure>
  )
}

/** The square area every round chart (radar, pizza) is drawn in, so they are all one size. */
export const CHART_BOX = 'relative mx-auto aspect-square w-full max-w-[380px]'

/**
 * Floating values box over a chart, placed beside the point (x, y in % of the chart box)
 * and turned towards the centre so it stays inside the card.
 */
export function ChartTip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  const centre = Math.abs(x - 50) < 15
  const right = x > 50
  const below = y < 50
  const dx = centre ? '-50%' : right ? 'calc(-100% - 8px)' : '8px'
  return (
    <div
      role="status"
      style={{
        left: `${x}%`,
        top: `${y}%`,
        transform: `translate(${dx}, ${below ? '8px' : 'calc(-100% - 8px)'})`,
      }}
      className="pointer-events-none absolute z-20 w-max max-w-[min(24rem,95%)] rounded-lg border border-border bg-surface-2/95 px-3 py-2 text-xs shadow-lg backdrop-blur"
    >
      {children}
    </div>
  )
}
