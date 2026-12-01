import { Swords, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PlayerRow } from '../data/db'
import { teamLabel, teamOf } from '../data/teams'
import { useConfig } from '../lib/config'
import { byLastName } from '../lib/names'
import { PLAN_KINDS, PLAN_TEAMS, planOf, planText, type Plan, type PlanKind } from '../lib/plans'
import { useSavePlan } from '../lib/useSavePlan'
import { Button } from './form'
import { PlayerSearch } from './PlayerSearch'
import { Chip } from './PositionChips'

const chipStyle = (colour: string) => ({
  color: colour,
  borderColor: `color-mix(in srgb, ${colour} 45%, transparent)`,
  backgroundColor: `color-mix(in srgb, ${colour} 14%, transparent)`,
})

/**
 * The player's plan as small chips (plan, then "⚔ n" for the players he competes with).
 * `onEdit` makes them a button that opens the editor.
 */
export function PlanChips({
  player,
  squad,
  onEdit,
}: {
  player: PlayerRow
  squad?: PlayerRow[]
  onEdit?: () => void
}) {
  const { plans } = useConfig()
  const plan = planOf(player)
  if (!plan.kind && !plan.rivals.length) return null
  const names = plan.rivals
    .map((id) => squad?.find((p) => p.id === id)?.name)
    .filter(Boolean)
    .join(', ')
  const body = (
    <>
      {plan.kind && (
        <span
          className="rounded border px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
          style={chipStyle(plans.colors[plan.kind])}
        >
          {planText(plan.kind, plan.team, plans.labels)}
        </span>
      )}
      {plan.rivals.length > 0 && (
        <span
          className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
          style={chipStyle(plans.colors.rivals)}
          title={`${plans.labels.rivals}: ${names || plan.rivals.length}`}
        >
          <Swords className="size-3" aria-hidden />
          {plan.rivals.length}
        </span>
      )}
    </>
  )
  return onEdit ? (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`Plan for ${player.name}`}
      className="inline-flex items-center gap-1"
    >
      {body}
    </button>
  ) : (
    <span className="inline-flex items-center gap-1">{body}</span>
  )
}

/** Plan editor: the plan, the team for promote/move down, and who he competes with. */
export function PlanEditor({
  player,
  squad,
  onDone,
}: {
  player: PlayerRow
  squad: PlayerRow[]
  onDone?: () => void
}) {
  const { plans } = useConfig()
  const [plan, setPlan] = useState<Plan>(() => planOf(player))
  const save = useSavePlan(squad)
  const current = teamOf(player)
  const teams = PLAN_TEAMS.filter((t) => t !== current)
  const others = squad
    .filter((p) => p.in_squad && p.id !== player.id && !plan.rivals.includes(p.id))
    .sort(byLastName)
    .map((p) => ({ id: p.id, name: p.name, detail: p.positions }))
  const setKind = (kind: PlanKind | null) =>
    setPlan({
      ...plan,
      kind,
      team:
        kind === 'promote' || kind === 'demote'
          ? plan.team && teams.includes(plan.team)
            ? plan.team
            : (teams[0] ?? null)
          : null,
    })
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">Plan</span>
        <div className="flex flex-wrap gap-1">
          <Chip on={!plan.kind} onClick={() => setKind(null)}>
            None
          </Chip>
          {PLAN_KINDS.map((k) => (
            <Chip key={k} on={plan.kind === k} onClick={() => setKind(k)}>
              {plans.labels[k]}
            </Chip>
          ))}
        </div>
      </div>
      {(plan.kind === 'promote' || plan.kind === 'demote') && (
        <div className="grid gap-1.5">
          <span className="text-xs font-semibold tracking-wide text-muted uppercase">
            {plans.labels[plan.kind]}
          </span>
          <div className="flex flex-wrap gap-1">
            {teams.map((t) => (
              <Chip key={t} on={plan.team === t} onClick={() => setPlan({ ...plan, team: t })}>
                {teamLabel(t)}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-1.5">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">
          {plans.labels.rivals}
        </span>
        {plan.rivals.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {plan.rivals.map((id) => (
              <span
                key={id}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border pl-2 text-sm"
              >
                {squad.find((p) => p.id === id)?.name ?? '?'}
                <button
                  type="button"
                  aria-label="Remove"
                  onClick={() => setPlan({ ...plan, rivals: plan.rivals.filter((x) => x !== id) })}
                  className="grid size-8 place-items-center text-muted hover:text-text"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </span>
            ))}
          </div>
        )}
        <PlayerSearch
          items={others}
          initial={others}
          onPick={(p) => setPlan({ ...plan, rivals: [...plan.rivals, p.id] })}
          placeholder="Add a player"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate({ player, plan }, { onSuccess: () => onDone?.() })}
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
        {onDone && (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
        {save.error && <span className="text-sm text-red-400">{save.error.message}</span>}
      </div>
    </div>
  )
}

/** The plan editor in a dialog (Squad). */
export function PlanDialog({
  player,
  squad,
  onClose,
}: {
  player: PlayerRow
  squad: PlayerRow[]
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => (e.preventDefault(), onClose())}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={`Plan for ${player.name}`}
      className="m-auto w-[calc(100%-2rem)] max-w-md overflow-visible rounded-2xl border border-border bg-surface p-5 text-text shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <h2 className="mb-3 text-lg font-semibold">{player.name}</h2>
      <PlanEditor player={player} squad={squad} onDone={onClose} />
    </dialog>
  )
}
