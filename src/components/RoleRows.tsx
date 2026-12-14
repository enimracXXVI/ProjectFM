import { clsx } from 'clsx'
import { type ReactNode } from 'react'
import type { AttributeValue } from '../import/types'
import { scoreTextColor } from '../lib/attributes'
import { scoreColor } from '../lib/roleFit'
import type { RoleDef } from '../data/roles'
import { attributeLabel } from '../data/config'
import { useConfig } from '../lib/config'
import { KEY_CHIP, PREFERRED_CHIP, KEY_TEXT, PREFERRED_TEXT } from '../lib/roleMarks'
import { RoleAbout } from './RoleAbout'
import { RoleAttributes } from './RoleAttributes'
import { canHover } from '../lib/hover'

/** A role with a player's fit (score null: no player, just the role). */
export interface RoleItem {
  role: RoleDef
  score: number | null
  natural: boolean
}

/**
 * Everything about one role: FM's description and tags, its key and preferred attributes; for a
 * player, his fit and his values.
 */
export function RoleDetails({
  attributes,
  fit,
}: {
  attributes?: Record<string, AttributeValue>
  fit: RoleItem
}) {
  return (
    <div className="grid content-start gap-2 text-xs">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-semibold">{fit.role.name}</span>
        <span className="text-xs text-muted">
          {fit.role.phase === 'ip' ? 'in possession' : 'out of possession'}
        </span>
        {fit.score !== null && (
          <span className={clsx('ml-auto font-semibold tabular-nums', scoreTextColor(fit.score))}>
            Fit {fit.score}
          </span>
        )}
      </p>
      {(fit.role.about || !!fit.role.tags?.length) && <RoleAbout role={fit.role} full />}
      {attributes ? (
        <RoleAttributes role={fit.role} attributes={attributes} />
      ) : (
        <AttributeNames role={fit.role} />
      )}
    </div>
  )
}

/** FM's key and preferred attributes of a role, by name (no player). */
function AttributeNames({ role }: { role: RoleDef }) {
  const config = useConfig()
  const row = (title: string, names: string[], key: boolean) =>
    names.length > 0 && (
      <div className="grid gap-1">
        <span className={clsx('text-xs font-semibold', key ? KEY_TEXT : PREFERRED_TEXT)}>
          {title}
        </span>
        <ul className="flex flex-wrap gap-1">
          {names.map((a) => (
            <li
              key={a}
              className={clsx('rounded-md border px-2 py-0.5', key ? KEY_CHIP : PREFERRED_CHIP)}
            >
              {attributeLabel(config, a)}
            </li>
          ))}
        </ul>
      </div>
    )
  return (
    <div className="grid gap-2">
      {row('Key attributes', role.key, true)}
      {row('Preferred attributes', role.preferred, false)}
    </div>
  )
}

/** One role with the player's fit (bar and number; none without a player). */
export function RoleRow({
  fit,
  on,
  seen,
  onEnter,
  onClick,
}: {
  fit: RoleItem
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
          'grid min-h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm',
          fit.score !== null && 'grid-cols-[minmax(0,1fr)_4rem_1.75rem]',
          on && 'text-accent ring-1 ring-accent/50',
          seen ? 'bg-surface-2' : on ? 'bg-accent/15' : 'hover:bg-surface-2',
        )}
      >
        <span className="truncate">{fit.role.name}</span>
        {fit.score !== null && (
          <>
            <span className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <span
                className={clsx('block h-full rounded-full', scoreColor(fit.score))}
                style={{ width: `${fit.score}%` }}
              />
            </span>
            <span
              className={clsx('text-right font-semibold tabular-nums', scoreTextColor(fit.score))}
            >
              {fit.score}
            </span>
          </>
        )}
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
