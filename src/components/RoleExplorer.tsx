import { clsx } from 'clsx'
import { useMemo, useState } from 'react'
import type { AttributeValue } from '../import/types'
import { useConfig } from '../lib/config'
import { canHover, roleRowsHint } from '../lib/hover'
import { pitchSpots, SPOT_POSITION } from '../lib/profile'
import { allRoleFits } from '../lib/roleFit'
import { PlainRow, RoleDetails, RoleRow, type RoleItem } from './RoleRows'
import { SpotsPitch } from './SpotsPitch'

const SHORT = 10
const PHASES = [
  ['ip', 'In possession'],
  ['oop', 'Out of possession'],
] as const

export interface ExplorerPlayer {
  positions: string | null
  ratings?: Record<string, number>
  attributes: Record<string, AttributeValue>
}

/** First pitch spot where a role is played (to open the pitch there). */
const spotOf = (positions: string[] | undefined) =>
  Object.entries(SPOT_POSITION).find(([, p]) => positions?.includes(p))?.[0] ?? null

/**
 * Roles (for a player, with his fit; else just the roles), by position: (optionally) a pitch to pick the position, the roles there
 * with his fit, and everything about the role under the pointer. Wider screens: pitch, list
 * and details side by side. Phones: stacked, a first tap shows the details, a second picks.
 */
export function RoleExplorer({
  player,
  value,
  onPick,
  pitch = false,
  spot: fixedSpot,
  phase: fixedPhase,
  top,
  pickLabel,
}: {
  /** Without one: every role, no fit, the pitch always on a position. */
  player?: ExplorerPlayer
  /** The role picked now. */
  value: string
  onPick: (id: string) => void
  /** Show the pitch to pick the position. */
  pitch?: boolean
  /** Without the pitch: the position (pitch spot), or none for all the positions he plays. */
  spot?: string | null
  /** One phase only (no switch). */
  phase?: 'ip' | 'oop'
  /** Choices above the roles (Playing position, None…). */
  top?: { label: string; on: boolean; pick: () => void }[]
  /** Button under the details on phones: "Highlight", "Train as". */
  pickLabel: string
}) {
  const { roles, roleWeights } = useConfig()
  const fits: RoleItem[] = useMemo(
    () =>
      player
        ? allRoleFits(player.attributes, player.positions, roles, roleWeights)
        : roles.map((role) => ({ role, score: null, natural: false })),
    [player, roles, roleWeights],
  )
  const picked = fits.find((f) => f.role.id === value) ?? null
  const [ownSpot, setOwnSpot] = useState<string | null>(() =>
    player ? null : (spotOf(picked?.role.positions) ?? 'MC'),
  )
  // Without a player there are no "his positions": a spot is always picked
  const setSpot = (s: string | null) => setOwnSpot(player ? s : (s ?? ownSpot))
  const [ownPhase, setPhase] = useState<'ip' | 'oop'>(picked?.role.phase ?? 'ip')
  const [previewId, setPreview] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const spot = pitch ? ownSpot : (fixedSpot ?? null)
  const phase = fixedPhase ?? ownPhase
  const hover = canHover()

  const position = spot ? SPOT_POSITION[spot] : null
  const list = fits.filter(
    (f) => f.role.phase === phase && (position ? f.role.positions.includes(position) : f.natural),
  )
  const shown = all ? list : list.slice(0, SHORT)
  const rating = spot ? player?.ratings?.[spot] : undefined
  const natural = spot ? new Set(pitchSpots(player?.positions ?? null)).has(spot) : true
  const preview: RoleItem | null = fits.find((f) => f.role.id === previewId) ?? null
  const details = preview ?? picked

  const changeSpot = (s: string) => {
    setSpot(ownSpot === s ? null : s)
    setAll(false)
  }

  return (
    <div
      className={clsx(
        'grid gap-3 text-sm',
        pitch ? 'md:grid-cols-[12rem_19rem_minmax(0,1fr)]' : 'md:grid-cols-[19rem_minmax(0,1fr)]',
      )}
    >
      {pitch && (
        <div className="grid content-start justify-items-center gap-1">
          <SpotsPitch
            data={player ?? { positions: null }}
            spot={spot}
            onSpot={(s) => (player || s !== ownSpot) && changeSpot(s)}
          />
          {player && (
            <button
              type="button"
              aria-pressed={spot === null}
              onClick={() => setSpot(null)}
              className={clsx(
                'text-xs',
                spot === null ? 'text-accent' : 'text-muted hover:text-text',
              )}
            >
              {player.positions ?? '–'} · his positions
            </button>
          )}
        </div>
      )}

      <div className="grid min-w-0 content-start gap-2">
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
          <p className="text-xs text-muted">{roleRowsHint()}</p>
        </div>
        {!fixedPhase && (
          <div
            className="grid grid-cols-2 rounded-md border border-border p-0.5 text-xs"
            role="group"
            aria-label="Phase"
          >
            {PHASES.map(([p, label]) => (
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
        )}
        {!!top?.length && (
          <div className="grid gap-0.5">
            {top.map((t) => (
              <PlainRow key={t.label} on={t.on} onClick={t.pick}>
                {t.label}
              </PlainRow>
            ))}
          </div>
        )}
        {list.length === 0 ? (
          <p className="text-xs text-muted">
            {position
              ? 'FM27 has no roles for this position in this phase.'
              : 'No roles for his positions in this phase.'}
          </p>
        ) : (
          <ul className="grid gap-0.5">
            {shown.map((f) => (
              <RoleRow
                key={f.role.id}
                fit={f}
                on={f.role.id === value}
                seen={f.role.id === details?.role.id && f.role.id !== value}
                onEnter={() => setPreview(f.role.id)}
                onClick={() =>
                  hover || f.role.id === previewId ? onPick(f.role.id) : setPreview(f.role.id)
                }
              />
            ))}
          </ul>
        )}
        {list.length > SHORT && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="justify-self-start px-2 text-xs text-accent"
          >
            {all ? 'Fewer' : `All ${list.length} roles`}
          </button>
        )}
      </div>

      {/* Details: always there on wider screens (the role under the pointer, else the one
          picked); on phones only after a tap */}
      <div
        className={clsx(
          'min-w-0 content-start gap-2 border-t border-border pt-3 md:grid md:border-t-0 md:border-l md:pt-0 md:pl-3',
          preview ? 'grid' : 'hidden',
        )}
      >
        {details ? (
          <>
            <RoleDetails attributes={player?.attributes} fit={details} />
            {!hover && preview && (
              <button
                type="button"
                onClick={() => onPick(preview.role.id)}
                className="min-h-10 rounded-lg bg-accent/15 font-semibold text-accent"
              >
                {pickLabel} {preview.role.name}
              </button>
            )}
          </>
        ) : (
          <p className="text-xs text-muted">
            Point at a role to see FM&apos;s description, its tags and its key and preferred
            attributes.
          </p>
        )}
      </div>
    </div>
  )
}
