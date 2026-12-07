import { clsx } from 'clsx'
import { useMemo, useState } from 'react'
import { scoreTextColor } from '../../lib/attributes'
import { useConfig } from '../../lib/config'
import { PITCH_SPOTS, pitchSpots, SPOT_POSITION } from '../../lib/profile'
import { allRoleFits, scoreColor } from '../../lib/roleFit'

import { usePopover, useOverall } from './pitchHooks'
import { type ProfileData } from './shared'

export const popoverBox =
  'absolute z-30 rounded-xl border border-accent/60 bg-surface p-3 shadow-2xl shadow-black/50'

/** The player's positions on a small pitch; listed positions are big dots. */
export function Pitch({
  positions,
  ratings,
  small,
}: {
  positions: string | null
  ratings?: Record<string, number>
  small?: boolean
}) {
  const listed = new Set(pitchSpots(positions))
  const spots = Object.keys(PITCH_SPOTS).filter((s) => listed.has(s) || (ratings?.[s] ?? 0) >= 10)
  return (
    <span
      className={clsx(
        'relative block aspect-[3/4] rounded-lg border border-emerald-800/70 bg-emerald-950/60',
        small ? 'w-14' : 'w-36',
      )}
    >
      {/* Halfway line and centre circle */}
      <span className="absolute inset-x-0 top-1/2 h-px bg-emerald-800/50" />
      {!small && (
        <span className="absolute top-1/2 left-1/2 size-8 -translate-1/2 rounded-full border border-emerald-800/50" />
      )}
      {spots.map((s) => {
        const [x, y] = PITCH_SPOTS[s]
        const r = ratings?.[s]
        const natural = listed.has(s)
        return (
          <span
            key={s}
            title={r !== undefined ? `${s}: ${r}` : s}
            className={clsx(
              'absolute -translate-1/2 rounded-full',
              natural
                ? 'bg-emerald-400'
                : r !== undefined && r >= 15
                  ? 'bg-lime-300'
                  : 'bg-amber-400',
              small ? (natural ? 'size-1.5' : 'size-1') : natural ? 'size-2.5' : 'size-2',
            )}
            style={{ left: `${x}%`, top: `${y}%` }}
          />
        )
      })}
    </span>
  )
}

/** Top roles for the player (or for one position), in or out of possession. */
export function BestRoles({ data, spot }: { data: ProfileData; spot?: string }) {
  const { roles, roleWeights } = useConfig()
  const [phase, setPhase] = useState<'ip' | 'oop'>('ip')
  // A position, or "natural" for all the positions he plays
  const [selected, setSelected] = useState(spot ?? 'natural')
  const fits = useMemo(
    () => allRoleFits(data.attributes, data.positions, roles, roleWeights),
    [data.attributes, data.positions, roles, roleWeights],
  )
  const listed = new Set(pitchSpots(data.positions))
  const position = selected !== 'natural' ? SPOT_POSITION[selected] : null
  const shown = fits
    .filter(
      (f) => f.role.phase === phase && (position ? f.role.positions.includes(position) : f.natural),
    )
    .slice(0, 5)
  return (
    <div className="grid gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Position"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="mr-auto min-h-8 min-w-0 rounded-md border border-border bg-surface-2 px-2 text-sm font-semibold"
        >
          <option value="natural">Best roles · his positions</option>
          {Object.keys(PITCH_SPOTS)
            .filter((s) => s !== 'SW' || listed.has('SW'))
            .map((s) => {
              const r = data.ratings?.[s]
              return (
                <option key={s} value={s}>
                  {SPOT_POSITION[s]}
                  {r !== undefined ? ` · ${r}` : ''}
                  {listed.has(s) ? ' ✓' : ''}
                </option>
              )
            })}
        </select>
        <div className="flex rounded-md border border-border p-0.5 text-xs" role="group">
          {(
            [
              ['ip', 'In possession'],
              ['oop', 'Out of possession'],
            ] as const
          ).map(([p, label]) => (
            <button
              key={p}
              type="button"
              aria-pressed={phase === p}
              onClick={() => setPhase(p)}
              className={clsx(
                'min-h-7 rounded px-1.5',
                phase === p ? 'bg-surface-2 text-text' : 'text-muted',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="text-muted">
          {position
            ? 'FM27 has no roles for this position in this phase.'
            : "No roles for the player's positions in this phase."}
        </p>
      ) : (
        <ul className="grid gap-1">
          {shown.map((f) => (
            <li key={f.role.id} className="grid grid-cols-[1fr_5rem_2rem] items-center gap-2">
              <span className="truncate">{f.role.name}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                <span
                  className={clsx('block h-full rounded-full', scoreColor(f.score))}
                  style={{ width: `${f.score}%` }}
                />
              </span>
              <span
                className={clsx('text-right font-semibold tabular-nums', scoreTextColor(f.score))}
              >
                {f.score}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Colour of a position spot: green where he plays, then by his rating there. */
function spotClass(natural: boolean, r: number | undefined) {
  if (natural) return 'bg-emerald-400 text-emerald-950'
  if (r === undefined) return 'bg-emerald-900/70 text-emerald-200/70'
  if (r >= 15) return 'bg-lime-300 text-lime-950'
  if (r >= 10) return 'bg-amber-400 text-amber-950'
  return 'bg-emerald-900/70 text-emerald-200/70'
}

/**
 * Every position on a pitch with his rating there (1–20, when the import has them).
 * A tap on a position shows the best roles there; the button below, his best roles overall.
 */
export function PositionsPitch({ data }: { data: ProfileData }) {
  const overall = useOverall(data)
  const { open, setOpen, ref } = usePopover()
  const [spot, setSpot] = useState<string | null>(null)
  const listed = new Set(pitchSpots(data.positions))
  const show = (s: string | null) => {
    if (open && spot === s) setOpen(false)
    else {
      setSpot(s)
      setOpen(true)
    }
  }
  return (
    <div ref={ref} className="relative flex flex-col items-center">
      <div className="relative aspect-[3/4] w-48 rounded-lg border border-emerald-800/70 bg-emerald-950/60">
        <span className="absolute inset-x-0 top-1/2 h-px bg-emerald-800/50" />
        <span className="absolute top-1/2 left-1/2 size-10 -translate-1/2 rounded-full border border-emerald-800/50" />
        <span className="absolute top-0 left-1/2 h-[9%] w-2/5 -translate-x-1/2 border-x border-b border-emerald-800/50" />
        <span className="absolute bottom-0 left-1/2 h-[9%] w-2/5 -translate-x-1/2 border-x border-t border-emerald-800/50" />
        {Object.entries(PITCH_SPOTS)
          // FM27 has no sweeper role: the spot only shows for a listed sweeper
          .filter(([s]) => s !== 'SW' || listed.has('SW'))
          .map(([s, [x, y]]) => {
            const r = data.ratings?.[s]
            const natural = listed.has(s)
            return (
              <button
                key={s}
                type="button"
                aria-label={`Best roles at ${SPOT_POSITION[s]}${r !== undefined ? `, rating ${r}` : ''}`}
                aria-pressed={open && spot === s}
                onClick={() => show(s)}
                className="absolute flex -translate-1/2 flex-col items-center"
                style={{ left: `${x}%`, top: `${y}%` }}
              >
                <span className="text-[8px] leading-none font-semibold text-emerald-200/80">
                  {s}
                </span>
                <span
                  className={clsx(
                    'mt-0.5 grid size-5 place-items-center rounded-full text-[10px] font-bold tabular-nums',
                    spotClass(natural, r),
                    open && spot === s && 'ring-2 ring-white',
                  )}
                >
                  {r ?? ''}
                </span>
              </button>
            )
          })}
      </div>
      <button
        type="button"
        aria-pressed={open && spot === null}
        onClick={() => show(null)}
        className="mt-1 text-xs text-muted hover:text-text"
      >
        {data.positions ?? '–'} · <span className="text-accent">best roles</span>
        {overall !== null && <> · Overall {overall}</>}
      </button>
      {open && (
        <div
          className={clsx(popoverBox, 'top-full left-0 mt-1 w-[23rem] max-w-[calc(100vw-2rem)]')}
        >
          <BestRoles key={spot ?? 'all'} data={data} spot={spot ?? undefined} />
        </div>
      )}
    </div>
  )
}
