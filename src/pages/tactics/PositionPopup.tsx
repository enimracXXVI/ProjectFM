import { clsx } from 'clsx'
import { ChevronDown, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { PlayerRow } from '../../data/db'
import { roleShort, type RoleDef } from '../../data/roles'
import { scoreTextColor } from '../../lib/attributes'
import { useConfig } from '../../lib/config'
import { RoleAttributes } from '../../components/RoleAttributes'
import { roleScore } from '../../lib/roleFit'
import { canPlay, positionRating } from '../../tactics/analysis'
import { POSITION_TEXT } from '../../tactics/positions'
import type { TacticSlot } from '../../tactics/types'
import { posOf, roleIdOf, type FmPosition } from '../../tactics/fm'
import { ratingSet } from '../../tactics/matchData'
import { byLastName } from '../../lib/names'
import { field, ClearableSelect } from './parts'
import { type Phase, PlayerInstructions } from './Instructions'
import { SlotCompare } from './SquadFit'

/** FM's description of the role and its tags (tap a tag for what it means). */
function RoleAbout({ role }: { role: RoleDef }) {
  const config = useConfig()
  const [tag, setTag] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  return (
    <div className="grid gap-1.5 text-xs">
      {!!role.tags?.length && (
        <div className="flex flex-wrap gap-1">
          {role.tags
            .map((t) => t.trim())
            .filter(Boolean)
            .map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tag === t}
                onClick={() => setTag(tag === t ? null : t)}
                className={clsx(
                  'min-h-7 rounded-full border px-2.5',
                  tag === t ? 'border-accent text-accent' : 'border-border text-muted',
                )}
              >
                {t}
              </button>
            ))}
        </div>
      )}
      {tag && config.fmCodes.roleTags[tag] && (
        <p className="rounded-lg bg-surface-2/60 p-2 text-muted">{config.fmCodes.roleTags[tag]}</p>
      )}
      {role.about && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={clsx('text-left text-muted hover:text-text', !open && 'line-clamp-2')}
        >
          {role.about}
        </button>
      )}
    </div>
  )
}

/**
 * The pop-up of a position on the pitch: its player, then two tabs, Role (the roles FM offers
 * there, each with the player's fit) and Instructions (the player instructions as cards).
 */
export function PositionPopup({
  slot,
  phase,
  roles,
  fmPosition,
  squad,
  used,
  spots,
  onPlace,
  onChange,
  onClose,
  replacements,
  slots,
  index,
}: {
  /** The pickers of the position's replacements. */
  replacements: ReactNode
  /** All the tactic's slots and this one's place among them (for the comparison). */
  slots: TacticSlot[]
  index: number
  slot: TacticSlot
  phase: Phase
  roles: RoleDef[]
  fmPosition: FmPosition | null
  squad: PlayerRow[]
  used: Set<string | null | undefined>
  /** FM's positions this slot can go to, with who is there now. */
  spots: { id: string; taken: string | null }[]
  /** Moves the slot to a free FM position, or swaps it with the slot at a taken one. */
  onPlace: (id: string) => void
  onChange: (patch: Partial<TacticSlot>) => void
  onClose: () => void
}) {
  const config = useConfig()
  const [tab, setTab] = useState<'role' | 'instructions' | 'players'>('role')
  const roleId = roleIdOf(slot, phase)
  const role = roles.find((r) => r.id === roleId) ?? null
  // Players able to play the position first (FM rating, Settings > Tactics), then by role fit
  const pos = posOf(slot, phase)
  const ranked = squad
    .map((p) => ({
      p,
      score: role ? roleScore(p.attributes, role, config.roleWeights) : null,
      rating: positionRating(p, pos),
      able: canPlay(p, pos, config.positionMin),
    }))
    .sort(
      (a, b) =>
        Number(b.able) - Number(a.able) ||
        (b.score ?? -1) - (a.score ?? -1) ||
        byLastName(a.p, b.p),
    )
  const current = squad.find((p) => p.id === slot.player) ?? null
  const setRole = (id: string | null) =>
    // A new role starts with FM's defaults: no player instructions set
    onChange(phase === 'ip' ? { role: id, pi: [] } : { roleOop: id, piOop: [], markOop: null })
  return (
    <div
      role="dialog"
      aria-label={`${fmPosition?.id ?? pos ?? 'Position'} ${phase === 'ip' ? 'in possession' : 'out of possession'}`}
      className="grid min-w-0 content-start gap-2 rounded-xl border border-accent/40 bg-surface p-3"
    >
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate font-semibold">
          {fmPosition?.id ?? (pos ? POSITION_TEXT[pos] : 'Position')}{' '}
          <span className="font-normal text-muted">
            {phase === 'ip' ? 'in possession' : 'out of possession'}
          </span>
        </h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <ClearableSelect
        label="Player"
        value={slot.player ?? ''}
        onChange={(v) => onChange({ player: v })}
      >
        <option value="">No player</option>
        {(
          [
            [`Rated ${config.positionMin}+ at ${pos ?? 'this position'}`, true],
            [`Rated under ${config.positionMin}`, false],
          ] as const
        ).map(([label, able]) => {
          const group = ranked.filter((x) => x.able === able)
          return group.length ? (
            <optgroup key={label} label={label}>
              {group.map(({ p, score, rating }) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {rating !== null ? ` · rated ${rating}` : ''}
                  {score !== null ? ` · fit ${score}` : ''}
                  {used.has(p.id) && slot.player !== p.id ? ' (in XI: swaps)' : ''}
                </option>
              ))}
            </optgroup>
          ) : null
        })}
      </ClearableSelect>
      {replacements}
      <div className="flex border-b border-border" role="tablist">
        {(
          [
            ['role', 'Role'],
            ['instructions', 'Instructions'],
            ['players', 'Players'],
          ] as const
        ).map(([t, label]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={clsx(
              'min-h-10 px-3 text-sm font-semibold',
              tab === t ? 'border-b-2 border-accent text-text' : 'text-muted hover:text-text',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="min-w-0">
        {tab === 'players' ? (
          <SlotCompare slot={slot} slots={slots} index={index} squad={squad} role={role} />
        ) : tab === 'role' ? (
          <div className="grid gap-3">
            <ul className="grid gap-1">
              {roleId && !role && (
                <li className="rounded-lg border border-amber-400/50 px-2 py-1.5 text-sm text-amber-200">
                  {config.roles.find((r) => r.id === roleId)?.name ?? '?'}: not offered here
                </li>
              )}
              {roles.map((r) => {
                const fit = current ? roleScore(current.attributes, r, config.roleWeights) : null
                const on = r.id === roleId
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setRole(on ? null : r.id)}
                      className={clsx(
                        'grid w-full grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm',
                        on ? 'border-accent bg-accent/10' : 'border-border hover:bg-surface-2',
                      )}
                    >
                      <span className="text-xs font-semibold text-muted">{roleShort(r)}</span>
                      <span className="truncate">{r.name}</span>
                      {fit !== null && (
                        <span className={clsx('font-semibold tabular-nums', scoreTextColor(fit))}>
                          {fit}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
            {role && current && <RoleAttributes role={role} attributes={current.attributes} />}
            {role && (role.about || role.tags?.length) && <RoleAbout role={role} />}
            <RatingGuide
              role={config.roles.find((r) => r.id === slot.role) ?? null}
              complexity={role?.fm?.complexity}
            />
            <label className="grid gap-1 text-sm">
              <span className="text-muted">
                Position {phase === 'ip' ? 'in possession' : 'out of possession'} (or drag the card)
              </span>
              <select
                value={fmPosition?.id ?? ''}
                onChange={(e) => e.target.value && onPlace(e.target.value)}
                className={field}
              >
                {!fmPosition && <option value="">?</option>}
                {spots.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.id}
                    {f.id === fmPosition?.id
                      ? ''
                      : f.taken
                        ? ` (${f.taken}: ${phase === 'ip' ? 'swap players' : 'swap places out of possession'})`
                        : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <PlayerInstructions
            slot={slot}
            phase={phase}
            role={role}
            fmPosition={fmPosition}
            onChange={onChange}
          />
        )}
      </div>
    </div>
  )
}

const SKIP_RATING = /^(Shootout|90min|Team Goals)/

/** How FM's match ratings reward and punish a role (FM's match data). */
function RatingGuide({ role, complexity }: { role: RoleDef | null; complexity?: number }) {
  const config = useConfig()
  const [open, setOpen] = useState(false)
  const set = ratingSet(role, config.matchData, config.fmCodes.roleCodeMask)
  if (!set && complexity === undefined) return null
  const items = (set ?? []).filter(([n, v]) => v !== 0 && !SKIP_RATING.test(n))
  const up = items.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  const down = items.filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1])
  const fmt = (v: number) => `${v > 0 ? '+' : ''}${(v / 1000).toFixed(v % 10 ? 3 : 2)}`
  return (
    <div className="grid gap-1 rounded-lg border border-border bg-surface-2/50 px-2 text-xs">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-[2.6rem] items-center gap-1 text-left"
      >
        <span className="font-semibold">How FM rates {role?.name ?? 'this role'}</span>
        {complexity !== undefined && <span className="text-muted">· complexity {complexity}</span>}
        <ChevronDown
          className={clsx('ml-auto size-3.5 shrink-0 text-muted', !open && '-rotate-90')}
          aria-hidden
        />
      </button>
      {open && set && (
        <>
          <p className="text-muted">
            Every player starts the match at {(config.matchData.ratings.start / 1000).toFixed(1)};
            each event below moves the rating (FM&apos;s match data, by in-possession role).
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <ul className="grid content-start gap-0.5">
              {up.map(([n, v]) => (
                <li key={n} className="flex justify-between gap-2">
                  <span>{n}</span>
                  <span className="text-emerald-400 tabular-nums">{fmt(v)}</span>
                </li>
              ))}
            </ul>
            <ul className="grid content-start gap-0.5">
              {down.map(([n, v]) => (
                <li key={n} className="flex justify-between gap-2">
                  <span>{n}</span>
                  <span className="text-red-400 tabular-nums">{fmt(v)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
      {open && !set && (
        <p className="text-muted">FM&apos;s rating data has no entry for this role.</p>
      )}
    </div>
  )
}
