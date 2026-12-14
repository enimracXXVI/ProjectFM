import { clsx } from 'clsx'
import { ChevronDown } from 'lucide-react'
import { useMemo } from 'react'
import { scoreTextColor } from '../lib/attributes'
import { useConfig } from '../lib/config'
import { allRoleFits } from '../lib/roleFit'
import { Popover } from './filters/FilterBar'
import { RoleExplorer, type ExplorerPlayer } from './RoleExplorer'

/**
 * A role for one phase as a button (the role and his fit), opening the role explorer: pitch,
 * the roles at the position picked, and everything about the role under the pointer.
 * Used wherever a role is picked: a player's training role (Squad > Training, Which focus?),
 * and, without a player, the role to rank or compare by (Squad, World, Compare).
 */
export function RolePickButton({
  player,
  name,
  phase,
  label,
  roleId,
  onPickRole,
  top = [],
  emptyText = '–',
  pending = false,
  failed = false,
  className,
}: {
  /** Without one: just the roles (no fit), either phase. */
  player?: ExplorerPlayer
  /** The player's name, for the pop-up's title. */
  name?: string
  /** One phase only. */
  phase?: 'ip' | 'oop'
  /** The column / box: "IP role", "In possession". */
  label: string
  /** The role picked now ('' for none). */
  roleId: string
  onPickRole: (id: string) => void
  /** Choices above the roles (Playing position, None…); `on` marks the current one. */
  top?: { label: string; on: boolean; pick: () => void }[]
  /** The button's text when no role is picked and no choice above is on. */
  emptyText?: string
  pending?: boolean
  failed?: boolean
  className?: string
}) {
  const { roles, roleWeights } = useConfig()
  const fit = useMemo(
    () =>
      player
        ? (allRoleFits(player.attributes, player.positions, roles, roleWeights).find(
            (f) => f.role.id === roleId,
          ) ?? null)
        : null,
    [player, roles, roleWeights, roleId],
  )
  const role = roles.find((r) => r.id === roleId)
  const title = name ? `${label} · ${name}` : label
  const text =
    (role &&
      (player || phase ? role.name : `${role.name} (${role.phase === 'ip' ? 'IP' : 'OOP'})`)) ??
    top.find((t) => t.on)?.label ??
    emptyText
  return (
    <Popover
      portal
      panelClassName="md:w-[60rem]"
      className={className}
      title={title}
      button={(open, toggle) => (
        <button
          type="button"
          aria-label={name ? `${label} for ${name}` : label}
          aria-expanded={open}
          disabled={pending}
          onClick={toggle}
          className={clsx(
            'flex min-h-9 w-full items-center gap-2 rounded-lg border border-border bg-surface-2 px-2 text-left text-sm',
            open && 'border-accent/60',
            failed && 'border-red-500',
            !role && 'text-muted',
          )}
        >
          <span className="min-w-0 flex-1 truncate">{text}</span>
          {fit && (
            <span className={clsx('font-semibold tabular-nums', scoreTextColor(fit.score))}>
              {fit.score}
            </span>
          )}
          <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      )}
    >
      {(close) => (
        <div className="grid gap-2">
          <p className="text-xs font-semibold text-muted">{title}</p>
          <RoleExplorer
            pitch
            phase={phase}
            player={player}
            value={roleId}
            onPick={(id) => {
              if (id !== roleId) onPickRole(id)
              close()
            }}
            top={top.map((t) => ({
              ...t,
              pick: () => {
                if (!t.on) t.pick()
                close()
              },
            }))}
            pickLabel={player ? 'Train as' : 'Pick'}
          />
        </div>
      )}
    </Popover>
  )
}
