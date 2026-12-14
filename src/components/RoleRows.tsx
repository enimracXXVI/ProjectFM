import { clsx } from 'clsx'
import { type ReactNode } from 'react'
import type { AttributeValue } from '../import/types'
import { scoreTextColor } from '../lib/attributes'
import { scoreColor, type RoleFit } from '../lib/roleFit'
import { RoleAbout } from './RoleAbout'
import { RoleAttributes } from './RoleAttributes'
import { canHover } from '../lib/hover'

/** Everything about one role for a player: fit, FM's description and tags, his key and preferred attributes. */
export function RoleDetails({
  attributes,
  fit,
}: {
  attributes: Record<string, AttributeValue>
  fit: RoleFit
}) {
  return (
    <div className="grid content-start gap-2 text-xs">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-semibold">{fit.role.name}</span>
        <span className="text-xs text-muted">
          {fit.role.phase === 'ip' ? 'in possession' : 'out of possession'}
        </span>
        <span className={clsx('ml-auto font-semibold tabular-nums', scoreTextColor(fit.score))}>
          Fit {fit.score}
        </span>
      </p>
      {(fit.role.about || !!fit.role.tags?.length) && <RoleAbout role={fit.role} full />}
      <RoleAttributes role={fit.role} attributes={attributes} />
    </div>
  )
}

/** One role with the player's fit (bar and number). */
export function RoleRow({
  fit,
  on,
  seen,
  onEnter,
  onClick,
}: {
  fit: RoleFit
  /** The role picked now. */
  on: boolean
  /** The role whose details show. */
  seen: boolean
  onEnter: () => void
  onClick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={on}
        onPointerEnter={(e) => e.pointerType === 'mouse' && onEnter()}
        // Keyboard on a desktop: details on focus (on touch screens a tap focuses too, and the
        // first tap must only show the details)
        onFocus={() => canHover() && onEnter()}
        onClick={onClick}
        className={clsx(
          'grid min-h-9 w-full grid-cols-[minmax(0,1fr)_4rem_1.75rem] items-center gap-2 rounded-md px-2 text-left text-sm',
          on && 'text-accent ring-1 ring-accent/50',
          seen ? 'bg-surface-2' : on ? 'bg-accent/15' : 'hover:bg-surface-2',
        )}
      >
        <span className="truncate">{fit.role.name}</span>
        <span className="h-1.5 overflow-hidden rounded-full bg-surface-2">
          <span
            className={clsx('block h-full rounded-full', scoreColor(fit.score))}
            style={{ width: `${fit.score}%` }}
          />
        </span>
        <span className={clsx('text-right font-semibold tabular-nums', scoreTextColor(fit.score))}>
          {fit.score}
        </span>
      </button>
    </li>
  )
}

/** A plain choice above the roles (Playing position, None…), styled like a role row. */
export function PlainRow({
  on,
  onClick,
  children,
}: {
  on: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={clsx(
        'flex min-h-9 w-full items-center rounded-md px-2 text-left text-sm',
        on ? 'bg-accent/15 text-accent ring-1 ring-accent/50' : 'hover:bg-surface-2',
      )}
    >
      {children}
    </button>
  )
}
