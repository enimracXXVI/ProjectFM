import { clsx } from 'clsx'
import { ConesIcon } from '../../components/ConesIcon'
import { useMemo, useState } from 'react'
import { RolePickButton } from '../../components/RolePickButton'
import { parsePositionRatings } from '../../lib/attributes'
import type { PlayerRow } from '../../data/db'
import { useConfig } from '../../lib/config'
import {
  INTENSITY_TEXT,
  NONE,
  PLAYING,
  REST_DAYS,
  TRAINING_KEYS,
  focusOf,
  ipTrainingRole,
  oopTrainingRole,
  restBack,
  restDaysLeft,
} from '../../training/individual'
import { focusesForPlayer } from '../../training/focus'
import { FocusAttributes, WhichFocus } from '../../components/WhichFocus'
import { setPlayerExtra } from '../../data/api'
import { parsePositions } from '../../lib/roleFit'
import type { RoleDef } from '../../data/roles'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type TrainingCells, TRAINING_COLS, dayMonth } from './trainingCells'

type Option = { value: string; label: string }

/**
 * One training setting of a player, editable like the team picker: saves straight away. The
 * next save import replaces it with what FM has.
 */
export function TrainingSelect({
  player,
  field,
  className,
}: {
  player: PlayerRow
  field: keyof TrainingCells
  className?: string
}) {
  const config = useConfig()
  const qc = useQueryClient()
  const mutation = useMutation({
    mutationFn: (patch: Record<string, string | null>) => setPlayerExtra(player, patch),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['players', player.career_id] })
      qc.invalidateQueries({ queryKey: ['player', player.id] })
    },
  })
  const x = player.extra
  const codes = config.trainingRoleCodes
  const mine = new Set(parsePositions(player.positions))
  const byFit = (phase: 'ip' | 'oop') => {
    const list = config.roles.filter((r) => r.phase === phase)
    const natural = list.filter((r) => r.positions.some((q) => mine.has(q)))
    return { natural, other: list.filter((r) => !natural.includes(r)) }
  }
  let value = ''
  let first: Option[] = []
  let groups: [string, Option[]][] = []
  let patchFor: (v: string) => Record<string, string | null> = () => ({})
  // Rest is counted from the game date the training was read on (else today)
  const asOf = () => x[TRAINING_KEYS.asOf] || new Date().toISOString().slice(0, 10)

  if (field === 'ip' || field === 'oop') {
    const key = field === 'ip' ? TRAINING_KEYS.ip : TRAINING_KEYS.oop
    const cur =
      field === 'ip'
        ? ipTrainingRole(x[key], codes, config.roles)
        : oopTrainingRole(x[key], codes, config.roles)
    const empty = field === 'ip' ? PLAYING : NONE
    value = !cur
      ? ''
      : 'playing' in cur && cur.playing
        ? PLAYING
        : 'none' in cur && cur.none
          ? NONE
          : cur.role
            ? `role:${cur.role.id}`
            : `raw:${x[key]}`
    first = [{ value: empty, label: field === 'ip' ? 'Playing position' : 'None' }]
    if (value.startsWith('raw:'))
      first.push({ value, label: `Role ${cur?.code ?? '?'} (not named yet)` })
    const { natural, other } = byFit(field)
    const opt = (r: RoleDef): Option => ({ value: `role:${r.id}`, label: r.name })
    groups = [
      ['His positions', natural.map(opt)],
      ['Other roles', other.map(opt)],
    ]
    patchFor = (v) => ({ [key]: v, [TRAINING_KEYS.asOf]: asOf() })
  } else if (field === 'focus') {
    value = x[TRAINING_KEYS.focus] ?? ''
    first = [{ value: '', label: 'None' }]
    const offered = focusesForPlayer(player.positions, config.trainingFocuses)
    if (value && !offered.some((f) => String(f.code) === value))
      first.push({
        value,
        label: focusOf(value, config.trainingFocuses)?.name ?? `Focus ${value}`,
      })
    groups = [
      [
        'Focus',
        focusesForPlayer(player.positions, config.trainingFocuses).map((f) => ({
          value: String(f.code),
          label: f.name,
        })),
      ],
    ]
    patchFor = (v) => ({ [TRAINING_KEYS.focus]: v, [TRAINING_KEYS.asOf]: asOf() })
  } else {
    const back = x[TRAINING_KEYS.rest]
    const resting = restDaysLeft(back, x[TRAINING_KEYS.asOf])
    value = resting && back ? 'resting' : (x[TRAINING_KEYS.intensity] ?? '')
    first = resting && back ? [{ value: 'resting', label: `Resting · back ${dayMonth(back)}` }] : []
    groups = [
      ['Intensity', Object.entries(INTENSITY_TEXT).map(([v, label]) => ({ value: v, label }))],
      [
        'No pitch or gym work',
        REST_DAYS.map(([n, label]) => ({ value: `rest:${n}`, label: `For ${label}` })),
      ],
    ]
    patchFor = (v): Record<string, string | null> =>
      v.startsWith('rest:')
        ? {
            [TRAINING_KEYS.rest]: restBack(asOf(), Number(v.slice(5))),
            [TRAINING_KEYS.asOf]: asOf(),
          }
        : { [TRAINING_KEYS.intensity]: v, [TRAINING_KEYS.rest]: '', [TRAINING_KEYS.asOf]: asOf() }
  }
  if (value === '' && field !== 'focus') first.unshift({ value: '', label: '–' })

  const label = TRAINING_COLS.find(([k]) => k === field)?.[1] ?? field
  if (field === 'ip' || field === 'oop')
    return (
      <TrainingRolePick
        player={player}
        phase={field}
        label={label}
        value={value}
        first={first}
        pending={mutation.isPending}
        failed={mutation.isError}
        onPick={(v) => mutation.mutate(patchFor(v))}
      />
    )
  return (
    <select
      aria-label={`${label} for ${player.name}`}
      value={value}
      disabled={mutation.isPending}
      onChange={(e) => e.target.value && mutation.mutate(patchFor(e.target.value))}
      className={clsx(
        'min-h-9 max-w-56 rounded-lg border border-border bg-surface-2 px-2 text-sm',
        mutation.isError && 'border-red-500',
        (value === '' || value === NONE || value === 'auto' || value.startsWith('raw:')) &&
          'text-muted',
        className,
      )}
    >
      {first.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {groups
        .filter(([, list]) => list.length)
        .map(([g, list]) => (
          <optgroup key={g} label={g}>
            {list.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))}
    </select>
  )
}

/**
 * The focus picker, the attributes the chosen focus works on (with the player's values) and a
 * "Which focus?" card comparing every focus FM offers him.
 */
export function FocusCell({ player }: { player: PlayerRow }) {
  const config = useConfig()
  const [open, setOpen] = useState(false)
  const focus = focusOf(player.extra[TRAINING_KEYS.focus], config.trainingFocuses)
  const full = focus ? config.trainingFocuses.find((f) => f.code === focus.code) : undefined
  return (
    <div className="grid w-64 gap-1">
      <div className="flex items-center gap-1">
        <TrainingSelect player={player} field="focus" className="min-w-0 flex-1" />
        <button
          type="button"
          aria-label={`Which focus for ${player.name}?`}
          title="Which focus?"
          onClick={() => setOpen(true)}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
        >
          <ConesIcon className="size-4" aria-hidden />
        </button>
      </div>
      {full && (
        <div className="px-1 text-xs whitespace-normal">
          <FocusAttributes player={player} focus={full} />
        </div>
      )}
      {open && <WhichFocus player={player} squad={player} onClose={() => setOpen(false)} />}
    </div>
  )
}

/** The role he trains in one phase: the role explorer button, saving what is picked. */
function TrainingRolePick({
  player,
  phase,
  label,
  value,
  first,
  pending,
  failed,
  onPick,
}: {
  player: PlayerRow
  phase: 'ip' | 'oop'
  label: string
  value: string
  first: Option[]
  pending: boolean
  failed: boolean
  onPick: (v: string) => void
}) {
  const explorer = useMemo(
    () => ({
      positions: player.positions,
      attributes: player.attributes,
      ratings: parsePositionRatings(player.extra['Reader positions']),
    }),
    [player],
  )
  return (
    <RolePickButton
      className="w-56"
      player={explorer}
      name={player.name}
      phase={phase}
      label={label}
      roleId={value.startsWith('role:') ? value.slice(5) : ''}
      onPickRole={(id) => onPick(`role:${id}`)}
      top={first
        .filter((o) => o.value !== '')
        .map((o) => ({ label: o.label, on: o.value === value, pick: () => onPick(o.value) }))}
      pending={pending}
      failed={failed}
    />
  )
}
