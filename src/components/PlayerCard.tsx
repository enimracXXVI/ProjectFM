import { clsx } from 'clsx'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Face } from './Pictures'

export interface CardFigure {
  label: string
  value: ReactNode
  className?: string
  title?: string
}

/**
 * A player as a card on phones: the same look for your squad and the world. First line: shirt
 * number (squad), face and the name, with the whole width so it is rarely cut. Second line:
 * positions, nation and club, then on the right the badges (status, plans), the scores and
 * age. Then the figures that matter for the list as a small grid. (Copying a name is on the
 * player's page.)
 */
export function PlayerCard({
  to,
  faceId,
  number,
  name,
  nameStyle,
  nameTitle,
  badges,
  right,
  meta,
  figures,
  dim,
  style,
}: {
  to: string
  faceId: number | null | undefined
  /** Squad: the shirt number column (keeps names lined up); world: left out */
  number?: number | null
  name: string
  nameStyle?: CSSProperties
  nameTitle?: string
  badges?: ReactNode
  right?: ReactNode
  meta?: ReactNode
  figures?: CardFigure[]
  dim?: boolean
  style?: CSSProperties
}) {
  const indent = number !== undefined ? 'pl-[4.75rem]' : 'pl-11'
  return (
    <Link
      to={to}
      className={clsx('block card p-3 active:bg-surface-2', dim && 'opacity-50')}
      style={style}
    >
      <div className="flex items-center gap-2">
        {number !== undefined && (
          <span className="w-6 shrink-0 text-right text-sm font-bold text-muted tabular-nums">
            {number ?? ''}
          </span>
        )}
        <Face id={faceId} className="size-9 shrink-0 rounded-full ring-1 ring-white/10" />
        <span className="min-w-0 flex-1 truncate font-semibold" style={nameStyle} title={nameTitle}>
          {name}
        </span>
      </div>
      {(meta || badges || right) && (
        <div className={clsx('-mt-1.5 flex items-center gap-2', indent)}>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {meta}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2 text-sm whitespace-nowrap">
            {badges && <span className="flex items-center gap-1">{badges}</span>}
            {right}
          </div>
        </div>
      )}
      {!!figures?.length && (
        <dl
          className={clsx(
            'mt-2 grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-x-2 gap-y-1.5',
            indent,
          )}
        >
          {figures.map((f, i) => (
            <div key={i} className="flex min-w-0 flex-col" title={f.title}>
              <dt className="line-clamp-2 flex-1 text-[10px] leading-tight tracking-wide break-words text-muted uppercase">
                {f.label}
              </dt>
              <dd className={clsx('truncate text-sm font-semibold tabular-nums', f.className)}>
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Link>
  )
}
