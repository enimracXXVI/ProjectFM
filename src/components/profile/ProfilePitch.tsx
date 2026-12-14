import { clsx } from 'clsx'
import { useMemo, useState } from 'react'
import { scoreTextColor } from '../../lib/attributes'
import { useConfig } from '../../lib/config'
import { PITCH_SPOTS, pitchSpots, SPOT_POSITION } from '../../lib/profile'
import { allRoleFits, scoreColor } from '../../lib/roleFit'

import { usePopover, useOverall } from './pitchHooks'
import { RoleAbout } from '../RoleAbout'
import { RoleAttributes } from '../RoleAttributes'
import { TEXT, useUrlState } from '../../lib/urlState'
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

const SHORT = 8
const canHover = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover)').matches

/** Everything about one role for this player: fit, FM's description and tags, his key and preferred attributes. */
export function RoleDetails({ data, role }: { data: ProfileData; role: RoleFitLike }) {
  return (
    <div className="grid gap-2 text-xs">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-semibold">{role.role.name}</span>
        <span className="text-xs text-muted">
          {role.role.phase === 'ip' ? 'in possession' : 'out of possession'}
        </span>
        <span
          className={clsx(
            'ml-auto font-semibold tabular-nums',
            role.score !== null && scoreTextColor(role.score),
          )}
        >
          Fit {role.score ?? '–'}
        </span>
      </p>
      {(role.role.about || !!role.role.tags?.length) && <RoleAbout role={role.role} full />}
      <RoleAttributes role={role.role} attributes={data.attributes} />
    </div>
  )
}
type RoleFitLike = ReturnType<typeof allRoleFits>[number]

/**
 * The roles for one position (or all his positions), in or out of possession, best first.
 * Hovering a role (a first tap on touch screens) shows everything about it underneath;
 * a click (a second tap) picks it: its attributes light up and the pop-up closes.
 */
export function BestRoles({
  data,
  spot,
  roleId,
  onPick,
}: {
  data: ProfileData
  /** A pitch spot, or none for all the positions he plays. */
  spot?: string
  roleId: string
  onPick: (id: string) => void
}) {
  const { roles, roleWeights } = useConfig()
  const fits = useMemo(
    () => allRoleFits(data.attributes, data.positions, roles, roleWeights),
    [data.attributes, data.positions, roles, roleWeights],
  )
  const picked = fits.find((f) => f.role.id === roleId)
  const [phase, setPhase] = useState<'ip' | 'oop'>(picked?.role.phase ?? 'ip')
  const [all, setAll] = useState(false)
  const position = spot ? SPOT_POSITION[spot] : null
  const list = fits.filter(
    (f) => f.role.phase === phase && (position ? f.role.positions.includes(position) : f.natural),
  )
  const [previewId, setPreview] = useState<string | null>(null)
  const preview = list.find((f) => f.role.id === previewId) ?? null
  const shown = all ? list : list.slice(0, SHORT)
  const rating = spot ? data.ratings?.[spot] : undefined
  const natural = spot ? new Set(pitchSpots(data.positions)).has(spot) : true
  const hover = canHover()
  return (
    <div className="grid gap-2 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <p className="font-semibold">
          {position ?? 'His positions'}
          {rating !== undefined && (
            <span
              className={clsx('ml-1.5 tabular-nums', natural ? 'text-emerald-400' : 'text-muted')}
            >
              {rating}/20
            </span>
          )}
        </p>
        <p className="text-xs text-muted">
          {hover ? 'hover for details, click to pick' : 'tap for details, tap again to pick'}
        </p>
      </div>
      <div
        className="grid grid-cols-2 rounded-md border border-border p-0.5 text-xs"
        role="group"
        aria-label="Phase"
      >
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
              'min-h-8 rounded px-1.5',
              phase === p ? 'bg-surface-2 text-text' : 'text-muted hover:text-text',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="text-xs text-muted">
          {position
            ? 'FM27 has no roles for this position in this phase.'
            : 'No roles for his positions in this phase.'}
        </p>
      ) : (
        <ul className="grid gap-0.5" onPointerLeave={() => hover && setPreview(null)}>
          {shown.map((f) => {
            const on = f.role.id === roleId
            const seen = f.role.id === previewId
            return (
              <li key={f.role.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setPreview(f.role.id)}
                  onClick={() => (hover || seen ? onPick(f.role.id) : setPreview(f.role.id))}
                  className={clsx(
                    'grid min-h-9 w-full grid-cols-[minmax(0,1fr)_4rem_1.75rem] items-center gap-2 rounded-md px-2 text-left',
                    on && 'text-accent ring-1 ring-accent/50',
                    seen ? 'bg-surface-2' : on ? 'bg-accent/15' : 'hover:bg-surface-2',
                  )}
                >
                  <span className="truncate">{f.role.name}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <span
                      className={clsx('block h-full rounded-full', scoreColor(f.score))}
                      style={{ width: `${f.score}%` }}
                    />
                  </span>
                  <span
                    className={clsx(
                      'text-right font-semibold tabular-nums',
                      scoreTextColor(f.score),
                    )}
                  >
                    {f.score}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {list.length > SHORT && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="justify-self-start text-xs text-accent"
        >
          {all ? 'Fewer' : `All ${list.length} roles`}
        </button>
      )}
      {preview && (
        <div className="grid gap-2 border-t border-border pt-2">
          <RoleDetails data={data} role={preview} />
          {!hover && (
            <button
              type="button"
              onClick={() => onPick(preview.role.id)}
              className="min-h-10 rounded-lg bg-accent/15 font-semibold text-accent"
            >
              Highlight {preview.role.name}
            </button>
          )}
        </div>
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

/** The pitch with every position and his rating there (1–20, when the import has them). */
function SpotsPitch({
  data,
  spot,
  onSpot,
}: {
  data: ProfileData
  spot: string | null
  onSpot: (s: string) => void
}) {
  const listed = new Set(pitchSpots(data.positions))
  return (
    <div className="relative mx-auto aspect-[3/4] w-48 rounded-lg border border-emerald-800/70 bg-emerald-950/60">
      <span className="absolute inset-x-0 top-1/2 h-px bg-emerald-800/50" />
      <span className="absolute top-1/2 left-1/2 size-10 -translate-1/2 rounded-full border border-emerald-800/50" />
      <span className="absolute top-0 left-1/2 h-[9%] w-2/5 -translate-x-1/2 border-x border-b border-emerald-800/50" />
      <span className="absolute bottom-0 left-1/2 h-[9%] w-2/5 -translate-x-1/2 border-x border-t border-emerald-800/50" />
      {Object.entries(PITCH_SPOTS)
        // FM27 has no sweeper role: the spot only shows for a listed sweeper
        .filter(([s]) => s !== 'SW' || listed.has('SW'))
        .map(([s, [x, y]]) => {
          const r = data.ratings?.[s]
          return (
            <button
              key={s}
              type="button"
              aria-label={`Roles at ${SPOT_POSITION[s]}${r !== undefined ? `, rating ${r}` : ''}`}
              aria-pressed={spot === s}
              onClick={() => onSpot(s)}
              className="absolute flex -translate-1/2 flex-col items-center p-1"
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <span className="text-[8px] leading-none font-semibold text-emerald-200/80">{s}</span>
              <span
                className={clsx(
                  'mt-0.5 grid size-5 place-items-center rounded-full text-[10px] font-bold tabular-nums transition-transform hover:scale-125',
                  spotClass(listed.has(s), r),
                  spot === s && 'scale-125 ring-2 ring-white',
                )}
              >
                {r ?? ''}
              </span>
            </button>
          )
        })}
    </div>
  )
}

/**
 * The pitch; a tap on a position opens the roles there in a pop-up (the link below, the roles
 * for all his positions). Picking a role there lights up its attributes and closes the pop-up.
 */
export function PositionsPitch({ data }: { data: ProfileData }) {
  const overall = useOverall(data)
  const [roleId, setRoleId] = useUrlState('highlight', '', TEXT)
  const { open, setOpen, ref } = usePopover()
  const [spot, setSpot] = useState<string | null>(null)
  const show = (s: string | null) => {
    if (open && spot === s) setOpen(false)
    else {
      setSpot(s)
      setOpen(true)
    }
  }
  const pick = (id: string) => {
    setRoleId(id)
    setOpen(false)
  }
  return (
    <div ref={ref} className="relative flex flex-col items-center">
      <SpotsPitch data={data} spot={open ? spot : null} onSpot={show} />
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
          <BestRoles
            key={spot ?? 'all'}
            data={data}
            spot={spot ?? undefined}
            roleId={roleId}
            onPick={pick}
          />
        </div>
      )}
    </div>
  )
}

/** Mobile pop-up: the pitch to choose a position, then its roles. */
export function RolesPopover({ data, onDone }: { data: ProfileData; onDone: () => void }) {
  const [roleId, setRoleId] = useUrlState('highlight', '', TEXT)
  const [spot, setSpot] = useState<string | null>(null)
  return (
    <div className="grid gap-3">
      <SpotsPitch data={data} spot={spot} onSpot={(s) => setSpot(spot === s ? null : s)} />
      <BestRoles
        key={spot ?? 'all'}
        data={data}
        spot={spot ?? undefined}
        roleId={roleId}
        onPick={(id) => {
          setRoleId(id)
          onDone()
        }}
      />
    </div>
  )
}
