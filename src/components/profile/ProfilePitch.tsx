import { clsx } from 'clsx'
import { useState } from 'react'
import { PITCH_SPOTS, pitchSpots } from '../../lib/profile'

import { usePopover, useOverall } from './pitchHooks'
import { RoleExplorer } from '../RoleExplorer'
import { SpotsPitch } from '../SpotsPitch'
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
          className={clsx(popoverBox, 'top-full left-0 mt-1 w-[46rem] max-w-[calc(100vw-2rem)]')}
        >
          <RoleExplorer
            key={spot ?? 'all'}
            player={data}
            spot={spot}
            value={roleId}
            onPick={pick}
            pickLabel="Highlight"
          />
        </div>
      )}
    </div>
  )
}

/** Mobile pop-up: the pitch to choose a position, its roles, and the role tapped. */
export function RolesPopover({ data, onDone }: { data: ProfileData; onDone: () => void }) {
  const [roleId, setRoleId] = useUrlState('highlight', '', TEXT)
  return (
    <RoleExplorer
      pitch
      player={data}
      value={roleId}
      onPick={(id) => {
        setRoleId(id)
        onDone()
      }}
      pickLabel="Highlight"
    />
  )
}
