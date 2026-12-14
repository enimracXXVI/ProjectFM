import { clsx } from 'clsx'
import { useState, type ReactNode } from 'react'
import type { AttributeValue } from '../import/types'
import { scoreTextColor } from '../lib/attributes'
import { scoreColor, type RoleFit } from '../lib/roleFit'
import { RoleAbout } from './RoleAbout'
import { canHover } from '../lib/hover'
import { RoleAttributes } from './RoleAttributes'

/** Everything about one role for a player: fit, FM's description and tags, his key and preferred attributes. */
export function RoleDetails({
  attributes,
  fit,
}: {
  attributes: Record<string, AttributeValue>
  fit: RoleFit
}) {
  return (
    <div className="grid gap-2 text-xs">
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

/**
 * Roles with the player's fit (bar and number), in groups. Hovering a role (a first tap on
 * touch screens) shows everything about it under the list; a click (a second tap, or the
 * button under the details) picks it.
 */
export function RoleRows({
  groups,
  attributes,
  value,
  onPick,
  limit,
  pickLabel = 'Highlight',
}: {
  groups: [string, RoleFit[]][]
  attributes: Record<string, AttributeValue>
  /** The role picked now (marked). */
  value: string
  onPick: (id: string) => void
  /** Rows shown per group before "All n roles". */
  limit?: number
  pickLabel?: string
}) {
  const [previewId, setPreview] = useState<string | null>(null)
  const [all, setAll] = useState<Record<string, boolean>>({})
  const hover = canHover()
  const preview = groups.flatMap(([, l]) => l).find((f) => f.role.id === previewId) ?? null
  const shownGroups = groups.filter(([, l]) => l.length)
  return (
    <div className="grid gap-2 text-sm">
      <div className="grid gap-2" onPointerLeave={() => hover && setPreview(null)}>
        {shownGroups.map(([title, list]) => {
          const shown = limit && !all[title] ? list.slice(0, limit) : list
          return (
            <div key={title} className="grid gap-0.5">
              {title && (
                <p className="px-2 pt-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  {title}
                </p>
              )}
              <ul className="grid gap-0.5">
                {shown.map((f) => (
                  <Row
                    key={f.role.id}
                    fit={f}
                    on={f.role.id === value}
                    seen={f.role.id === previewId}
                    onEnter={() => setPreview(f.role.id)}
                    onClick={() =>
                      hover || f.role.id === previewId ? onPick(f.role.id) : setPreview(f.role.id)
                    }
                  />
                ))}
              </ul>
              {limit !== undefined && list.length > limit && (
                <button
                  type="button"
                  onClick={() => setAll({ ...all, [title]: !all[title] })}
                  className="justify-self-start px-2 text-xs text-accent"
                >
                  {all[title] ? 'Fewer' : `All ${list.length} roles`}
                </button>
              )}
            </div>
          )
        })}
      </div>
      {preview && (
        <div className="grid gap-2 border-t border-border pt-2">
          <RoleDetails attributes={attributes} fit={preview} />
          {!hover && (
            <button
              type="button"
              onClick={() => onPick(preview.role.id)}
              className="min-h-10 rounded-lg bg-accent/15 font-semibold text-accent"
            >
              {pickLabel} {preview.role.name}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Row({
  fit,
  on,
  seen,
  onEnter,
  onClick,
}: {
  fit: RoleFit
  on: boolean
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
        onClick={onClick}
        className={clsx(
          'grid min-h-9 w-full grid-cols-[minmax(0,1fr)_4rem_1.75rem] items-center gap-2 rounded-md px-2 text-left',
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
