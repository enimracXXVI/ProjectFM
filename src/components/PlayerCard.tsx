import { clsx } from 'clsx'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Face } from './Pictures'
import { Pitch } from './profile/ProfilePitch'

interface CardFigure {
  label: string
  value: ReactNode
  className?: string
  title?: string
}

/**
 * A player as a card on phones: the same look for your squad and the world. Left: face, and
 * his positions on a small pitch under it. Right, one line each and never wrapping (so every
 * card is as tall as the next): shirt number (squad) and name with the scores on the right,
 * then the lines the list gives (meta), then its figures as a small grid. (Copying a name is
 * on the player's page.)
 */
export function PlayerCard({
  to,
  faceId,
  number,
  name,
  nameStyle,
  nameTitle,
  positions,
  badges,
  right,
  meta,
  figures,
  dim,
  style,
}: {
  to: string
  faceId: number | null | undefined
  /** Squad: the shirt number before the name; world: left out */
  number?: number | null
  name: string
  nameStyle?: CSSProperties
  nameTitle?: string
  /** FM's position text ("AM (L), ST (C)"), shown on the pitch under the face. */
  positions: string | null
  badges?: ReactNode
  right?: ReactNode
  /** The lines under the name: each child is one line. */
  meta?: ReactNode
  figures?: CardFigure[]
  dim?: boolean
  style?: CSSProperties
}) {
  return (
    <Link
      to={to}
      className={clsx('flex gap-3 card p-3 active:bg-surface-2', dim && 'opacity-50')}
      style={style}
    >
      <div
        className="flex w-14 shrink-0 flex-col items-center gap-2"
        title={positions ?? undefined}
      >
        <Face id={faceId} className="size-12 shrink-0 rounded-full ring-1 ring-white/10" />
        <Pitch positions={positions} small />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex min-w-0 items-center gap-2">
          {number != null && (
            <span className="shrink-0 text-sm font-bold text-muted tabular-nums">{number}</span>
          )}
          <span
            className="min-w-0 flex-1 truncate font-semibold"
            style={nameStyle}
            title={nameTitle}
          >
            {name}
          </span>
          {(badges || right) && (
            <span className="flex shrink-0 items-center gap-2 text-sm whitespace-nowrap">
              {badges && <span className="flex items-center gap-1">{badges}</span>}
              {right}
            </span>
          )}
        </div>
        {meta && (
          <div className="grid gap-1.5 text-xs text-muted [&>*]:flex [&>*]:h-5 [&>*]:min-w-0 [&>*]:items-center [&>*]:gap-2 [&>*]:overflow-hidden [&>*]:whitespace-nowrap">
            {meta}
          </div>
        )}
        {!!figures?.length && (
          <dl className="mt-0.5 grid grid-cols-3 gap-x-2 gap-y-1.5">
            {figures.map((f, i) => (
              <div key={i} className="flex min-w-0 flex-col" title={f.title}>
                <dt className="truncate text-[10px] leading-tight tracking-wide text-muted uppercase">
                  {f.label}
                </dt>
                <dd className={clsx('truncate text-sm font-semibold tabular-nums', f.className)}>
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Link>
  )
}
