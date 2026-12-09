import { clsx } from 'clsx'
import { X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { attributeLabel } from '../data/config'
import { setPlayerExtra } from '../data/api'
import type { PlayerRow } from '../data/db'
import type { RoleDef } from '../data/roles'
import type { AttributeValue } from '../import/types'
import { attrColor, attrNumber, formatAttr } from '../lib/attributes'
import { useConfig } from '../lib/config'
import { parsePositions } from '../lib/roleFit'
import { focusesForPlayer, focusesForRoles, type TrainingFocus } from '../training/focus'
import { NONE, PLAYING, TRAINING_KEYS } from '../training/individual'
import { suggestionRoles } from '../training/suggest'
import { focusValues } from '../pages/squad/trainingCells'
import { ConesIcon } from './ConesIcon'
import { FocusSuggestionList } from './FocusSuggestion'

/** What the focus suggestion needs: any player, squad or world. */
export interface FocusPlayer {
  name: string
  attributes: Record<string, AttributeValue>
  positions: string | null
  /** Your players: the training read from the save (roles, focus). */
  extra?: Record<string, string>
}

/** The attributes a focus works on, with the player's values in attribute colours. */
export function FocusAttributes({
  player,
  focus,
}: {
  player: { attributes: Record<string, AttributeValue> }
  focus: TrainingFocus
}) {
  const config = useConfig()
  if (!focus.attributes.length)
    return (
      <span className="text-muted" title="Set them in Settings > Training focuses">
        No attributes set
      </span>
    )
  return (
    <span className="flex flex-wrap gap-x-2 gap-y-0.5">
      {focusValues(player, focus).values.map(({ a, v }) => (
        <span key={a} className="whitespace-nowrap">
          <span className="text-muted">
            {config.attributes[a]?.abbr || attributeLabel(config, a)}
          </span>{' '}
          <span className={clsx('font-semibold tabular-nums', attrColor(v))}>{formatAttr(v)}</span>
        </span>
      ))}
    </span>
  )
}

const NO_ROLE = 'none'

/** A role picker for one phase: his positions first, then the rest. */
function RolePick({
  label,
  phase,
  value,
  onChange,
  positions,
}: {
  label: string
  phase: 'ip' | 'oop'
  value: string
  onChange: (v: string) => void
  positions: string | null
}) {
  const { roles } = useConfig()
  const mine = new Set(parsePositions(positions))
  const list = roles.filter((r) => r.phase === phase)
  const natural = list.filter((r) => r.positions.some((q) => mine.has(q)))
  const other = list.filter((r) => !natural.includes(r))
  const opt = (r: RoleDef) => (
    <option key={r.id} value={r.id}>
      {r.name}
    </option>
  )
  return (
    <label className="grid min-w-0 flex-1 gap-0.5 text-xs text-muted">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-9 w-full rounded-lg border border-border bg-surface-2 px-2 text-sm text-text"
      >
        <option value={NO_ROLE}>{phase === 'ip' ? 'Playing position' : 'None'}</option>
        {natural.length > 0 && <optgroup label="His positions">{natural.map(opt)}</optgroup>}
        {other.length > 0 && <optgroup label="Other roles">{other.map(opt)}</optgroup>}
      </select>
    </label>
  )
}

/**
 * Every focus FM offers the player, the ones helping the picked roles first. The roles start as
 * the ones he trains (from the save), else his best natural fit. With `squad` (your player),
 * picking a focus sets it.
 */
export function WhichFocus({
  player,
  squad,
  onClose,
}: {
  player: FocusPlayer
  squad?: PlayerRow
  onClose: () => void
}) {
  const config = useConfig()
  const qc = useQueryClient()
  const mutation = useMutation({
    mutationFn: (code: string) =>
      setPlayerExtra(squad!, {
        [TRAINING_KEYS.focus]: code,
        [TRAINING_KEYS.asOf]:
          squad!.extra[TRAINING_KEYS.asOf] || new Date().toISOString().slice(0, 10),
      }),
    onSuccess: onClose,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['players', squad!.career_id] })
      qc.invalidateQueries({ queryKey: ['player', squad!.id] })
    },
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  const start = useMemo(() => suggestionRoles(player, config), [player, config])
  const [ip, setIpState] = useState(
    () => start.find((r) => r.role.phase === 'ip')?.role.id ?? NO_ROLE,
  )
  const [oop, setOopState] = useState(
    () => start.find((r) => r.role.phase === 'oop')?.role.id ?? NO_ROLE,
  )
  // Your player: a role picked here is his training role too (as in Squad > Training)
  const roleSave = useMutation({
    mutationFn: (patch: Record<string, string>) =>
      setPlayerExtra(squad!, {
        ...patch,
        [TRAINING_KEYS.asOf]:
          squad!.extra[TRAINING_KEYS.asOf] || new Date().toISOString().slice(0, 10),
      }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['players', squad!.career_id] })
      qc.invalidateQueries({ queryKey: ['player', squad!.id] })
    },
  })
  const setIp = (v: string) => {
    setIpState(v)
    if (squad) roleSave.mutate({ [TRAINING_KEYS.ip]: v === NO_ROLE ? PLAYING : `role:${v}` })
  }
  const setOop = (v: string) => {
    setOopState(v)
    if (squad) roleSave.mutate({ [TRAINING_KEYS.oop]: v === NO_ROLE ? NONE : `role:${v}` })
  }
  const roles = config.roles.filter((r) => r.id === ip || r.id === oop)
  const offered = focusesForPlayer(player.positions, config.trainingFocuses)
  const helping = roles.length
    ? focusesForRoles(
        offered,
        roles,
        (a) => attrNumber(player.attributes[a]),
        config.focusWeights,
      ).filter((r) => r.gain > 0)
    : []
  const rows = offered
    .filter((f) => !helping.some((h) => h.focus.code === f.code))
    .map((f) => ({ f, ...focusValues(player, f) }))
    .sort((a, b) => (a.avg ?? 99) - (b.avg ?? 99))
  const current = player.extra?.[TRAINING_KEYS.focus] ?? ''
  const pick = squad ? (code: string) => mutation.mutate(code) : undefined
  const Item = pick ? 'button' : 'div'
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Which focus for ${player.name}?`}
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 text-left font-normal whitespace-normal"
      onClick={onClose}
    >
      <div
        className="grid max-h-[85dvh] w-full max-w-lg grid-rows-[auto_minmax(0,1fr)] card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grid gap-2 border-b border-border p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold">Which focus for {player.name}?</p>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="-m-1 grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <div className="flex gap-2">
            <RolePick
              label="In possession"
              phase="ip"
              value={ip}
              onChange={setIp}
              positions={player.positions}
            />
            <RolePick
              label="Out of possession"
              phase="oop"
              value={oop}
              onChange={setOop}
              positions={player.positions}
            />
          </div>
        </div>
        <div className="grid content-start gap-3 overflow-y-auto p-2">
          {roles.length > 0 && (
            <section className="grid gap-1">
              {helping.length === 0 && (
                <p className="px-1 text-sm text-muted">
                  No focus works on these roles&apos; attributes (Settings &gt; Training focuses).
                </p>
              )}
              <FocusSuggestionList
                rows={helping}
                current={current}
                onPick={pick}
                disabled={mutation.isPending}
              />
            </section>
          )}
          <section className="grid gap-1">
            {roles.length > 0 && rows.length > 0 && (
              <p className="px-1 text-xs font-semibold tracking-wide text-muted uppercase">
                Other focuses
              </p>
            )}
            <ul className="grid gap-1">
              {pick && (
                <li>
                  <button
                    type="button"
                    onClick={() => pick('')}
                    className={clsx(
                      'w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2',
                      current === '' && 'bg-accent/15',
                    )}
                  >
                    None
                  </button>
                </li>
              )}
              {rows.map(({ f, avg }) => (
                <li key={f.code}>
                  <Item
                    {...(pick
                      ? {
                          type: 'button' as const,
                          disabled: mutation.isPending,
                          onClick: () => pick(String(f.code)),
                        }
                      : {})}
                    className={clsx(
                      'grid w-full gap-0.5 rounded-lg px-3 py-2 text-left text-sm',
                      pick && 'hover:bg-surface-2',
                      current === String(f.code) && 'bg-accent/15 ring-1 ring-accent/50',
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{f.name}</span>
                      {avg !== null && (
                        <span className="text-xs text-muted tabular-nums">
                          avg {avg.toFixed(1)}
                        </span>
                      )}
                    </span>
                    <span className="text-xs">
                      <FocusAttributes player={player} focus={f} />
                    </span>
                  </Item>
                </li>
              ))}
            </ul>
          </section>
        </div>
        {(mutation.error ?? roleSave.error) && (
          <p className="px-3 pb-3 text-sm text-red-400">
            {((mutation.error ?? roleSave.error) as Error).message}
          </p>
        )}
      </div>
    </div>
  )
}

/** The suggested focus as one line (cones icon + name); tapping it opens the pop-up. */
export function FocusLine({ player, squad }: { player: FocusPlayer; squad?: PlayerRow }) {
  const config = useConfig()
  const [open, setOpen] = useState(false)
  const best = useMemo(() => {
    const roles = suggestionRoles(player, config).map((r) => r.role)
    if (!roles.length) return null
    const offered = focusesForPlayer(player.positions, config.trainingFocuses)
    const top = focusesForRoles(
      offered,
      roles,
      (a) => attrNumber(player.attributes[a]),
      config.focusWeights,
    )[0]
    return top && top.gain > 0 ? top.focus : null
  }, [player, config])
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-8 max-w-full items-center gap-1.5 text-xs text-muted hover:text-text"
      >
        <ConesIcon className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">
          Focus: <span className="font-semibold text-text">{best?.name ?? '–'}</span>
        </span>
      </button>
      {open && <WhichFocus player={player} squad={squad} onClose={() => setOpen(false)} />}
    </>
  )
}
