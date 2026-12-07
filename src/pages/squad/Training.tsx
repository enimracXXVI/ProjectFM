import { clsx } from 'clsx'
import { ConesIcon } from '../../components/ConesIcon'
import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { attributeLabel } from '../../data/config'
import type { PlayerRow } from '../../data/db'
import { attrColor, attrNumber, formatAttr } from '../../lib/attributes'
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
import { focusesForPlayer, focusesForRole, type TrainingFocus } from '../../training/focus'
import { KEY_TEXT, PREFERRED_TEXT } from '../../lib/roleMarks'
import { setPlayerExtra } from '../../data/api'
import { parsePositions } from '../../lib/roleFit'
import type { RoleDef } from '../../data/roles'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type TrainingCells, TRAINING_COLS, dayMonth, focusValues } from './trainingCells'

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

/** The attributes a focus works on, with the player's values in attribute colours. */
function FocusAttributes({ player, focus }: { player: PlayerRow; focus: TrainingFocus }) {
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
      {open && <WhichFocus player={player} onClose={() => setOpen(false)} />}
    </div>
  )
}

/** Every focus FM offers the player, weakest attributes first; picking one sets it. */
function WhichFocus({ player, onClose }: { player: PlayerRow; onClose: () => void }) {
  const config = useConfig()
  const qc = useQueryClient()
  const mutation = useMutation({
    mutationFn: (code: string) =>
      setPlayerExtra(player, {
        [TRAINING_KEYS.focus]: code,
        [TRAINING_KEYS.asOf]:
          player.extra[TRAINING_KEYS.asOf] || new Date().toISOString().slice(0, 10),
      }),
    onSuccess: onClose,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['players', player.career_id] })
      qc.invalidateQueries({ queryKey: ['player', player.id] })
    },
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  const current = player.extra[TRAINING_KEYS.focus] ?? ''
  const offered = focusesForPlayer(player.positions, config.trainingFocuses)
  // The in-possession role he trains: his key, then preferred attributes come first
  const role =
    ipTrainingRole(player.extra[TRAINING_KEYS.ip], config.trainingRoleCodes, config.roles)?.role ??
    null
  const ranked = role ? focusesForRole(offered, role, (a) => attrNumber(player.attributes[a])) : []
  const helping = ranked.filter((r) => r.gain > 0)
  const rows = offered
    .filter((f) => !helping.some((h) => h.focus.code === f.code))
    .map((f) => ({ f, ...focusValues(player, f) }))
    .sort((a, b) => (a.avg ?? 99) - (b.avg ?? 99))
  const pick = (code: string) => mutation.mutate(code)
  const attrs = (list: { attribute: string; value: number | null }[]) =>
    list.map(({ attribute, value }) => (
      <span key={attribute} className="whitespace-nowrap">
        <span className="text-muted">{attributeLabel(config, attribute)}</span>{' '}
        <span className={clsx('font-semibold tabular-nums', attrColor(value ?? undefined))}>
          {value ?? '–'}
        </span>
      </span>
    ))
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Which focus for ${player.name}?`}
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 whitespace-normal"
      onClick={onClose}
    >
      <div
        className="grid max-h-[85dvh] w-full max-w-lg grid-rows-[auto_minmax(0,1fr)] card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-border p-3">
          <div>
            <p className="font-semibold">Which focus for {player.name}?</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="grid content-start gap-3 overflow-y-auto p-2">
          {role ? (
            <section className="grid gap-1">
              {helping.length === 0 && (
                <p className="px-1 text-sm text-muted">
                  No focus works on this role&apos;s attributes (Settings &gt; Training focuses).
                </p>
              )}
              <ul className="grid gap-1">
                {helping.map((r, k) => (
                  <li key={r.focus.code}>
                    <button
                      type="button"
                      disabled={mutation.isPending}
                      onClick={() => pick(String(r.focus.code))}
                      className={clsx(
                        'grid w-full gap-0.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2',
                        current === String(r.focus.code) && 'bg-accent/15 ring-1 ring-accent/50',
                      )}
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        {r.focus.name}
                        {k === 0 && (
                          <span className="rounded bg-accent/20 px-1.5 py-0.5 text-[10px] tracking-wide text-accent uppercase">
                            Suggested
                          </span>
                        )}
                      </span>
                      {r.key.length > 0 && (
                        <span className="flex flex-wrap gap-x-2 text-xs">
                          <span className={KEY_TEXT}>Key</span>
                          {attrs(r.key)}
                        </span>
                      )}
                      {r.preferred.length > 0 && (
                        <span className="flex flex-wrap gap-x-2 text-xs">
                          <span className={PREFERRED_TEXT}>Preferred</span>
                          {attrs(r.preferred)}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="grid gap-1">
            {role && rows.length > 0 && (
              <p className="px-1 text-xs font-semibold tracking-wide text-muted uppercase">
                Other focuses
              </p>
            )}
            <ul className="grid gap-1">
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
              {rows.map(({ f, avg }) => (
                <li key={f.code}>
                  <button
                    type="button"
                    disabled={mutation.isPending}
                    onClick={() => pick(String(f.code))}
                    className={clsx(
                      'grid w-full gap-0.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2',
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
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
        {mutation.isError && (
          <p className="px-3 pb-3 text-sm text-red-400">{(mutation.error as Error).message}</p>
        )}
      </div>
    </div>
  )
}
