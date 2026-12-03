import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import { InfoTip } from './ChartFrame'

/**
 * Page title. `info` (what the page is for) sits behind an (i); `count` (how many rows
 * the page lists) is a small number beside the title, not a line of its own.
 */
export function PageHeader({
  title,
  info,
  count,
  actions,
}: {
  title: string
  info?: ReactNode
  count?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {count !== undefined && count !== null && (
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted tabular-nums">
            {count}
          </span>
        )}
        {info && <InfoTip text={info} label={`About ${title}`} />}
      </div>
      {actions}
    </div>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={clsx('rounded-xl border border-border bg-surface p-4', className)}>
      {children}
    </section>
  )
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Card>
      <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </Card>
  )
}

export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <Card className="border-dashed text-center text-sm text-muted">
      <p className="py-8">{children}</p>
    </Card>
  )
}
