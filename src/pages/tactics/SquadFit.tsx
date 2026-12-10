import { clsx } from 'clsx'
import { Lock, LockOpen, Wand2 } from 'lucide-react'
import { Button } from '../../components/form'
import type { PlayerRow } from '../../data/db'
import { roleShort, type RoleDef } from '../../data/roles'
import { scoreTextColor } from '../../lib/attributes'
import { useConfig } from '../../lib/config'
import { AttributeGrid } from '../../components/AttributeGrid'
import {
  benchCover,
  gradeTactic,
  playsPosition,
  positionRating,
  slotScore,
  suggestBackups,
  suggestions,
  withPlayer,
} from '../../tactics/analysis'
import type { TacticSlot } from '../../tactics/types'
import { fmPositions, inFmPositionOrder } from '../../tactics/fm'
import { shortName } from '../../lib/names'
import { ClearableSelect, Section } from './parts'
import { backupProblems, backupsOf, injured } from './backups'

/** Squad fit of the tactic: team and slot scores, best XI, suggestions and bench cover. */
export function SquadFit({
  slots,
  squad,
  locked,
  youth,
  onYouth,
  onLock,
  onSlots,
  best,
  open,
  onToggle,
}: {
  slots: TacticSlot[]
  squad: PlayerRow[]
  locked: Set<number>
  youth: boolean
  onYouth: (v: boolean) => void
  onLock: (i: number) => void
  onSlots: (slots: TacticSlot[]) => void
  /** The best XI (player per slot), worked out by the page. */
  best: (string | null)[]
  open: boolean
  onToggle: () => void
}) {
  const config = useConfig()
  const ctx = { roles: config.roles, weights: config.roleWeights, fmCodes: config.fmCodes }
  const { fits, team } = gradeTactic(slots, squad, ctx)
  const tips = suggestions(slots, squad, ctx, 5, locked)
  const cover = benchCover(slots, squad, ctx)
  const bestTeam = gradeTactic(
    slots.map((s, i) => ({ ...s, player: best[i] })),
    squad,
    ctx,
  ).team
  const roleName = (id: string | null | undefined) => {
    const r = config.roles.find((x) => x.id === id)
    return r ? roleShort(r) : '–'
  }
  return (
    <Section title={`Squad fit · ${team ?? '–'}`} open={open} onToggle={onToggle}>
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <p className="text-xs text-muted">Squad fit</p>
          <p
            className={clsx(
              'text-3xl font-bold tabular-nums',
              team !== null && scoreTextColor(team),
            )}
          >
            {team ?? '–'}
          </p>
        </div>
        {bestTeam !== null && bestTeam !== team && (
          <p className="text-sm text-muted">
            Best XI would score{' '}
            <span className={clsx('font-semibold', scoreTextColor(bestTeam))}>{bestTeam}</span>
          </p>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <Button onClick={() => onSlots(slots.map((s, i) => ({ ...s, player: best[i] })))}>
            <Wand2 className="size-4" aria-hidden /> Pick best XI
          </Button>
        </div>
      </div>
      <label className="flex min-h-9 items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={youth} onChange={(e) => onYouth(e.target.checked)} />
        Include U20 and U18 players
      </label>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-1 pr-1 font-normal" title="Lock: Pick best XI keeps this player">
                <Lock className="size-3.5" aria-label="Lock" />
              </th>
              <th className="py-1 pr-2 font-normal">Pos</th>
              <th className="py-1 pr-2 font-normal">Roles</th>
              <th className="py-1 pr-2 font-normal">Player</th>
              <th className="py-1 pr-2 text-right font-normal">Fit</th>
              <th className="py-1 pr-2 font-normal">Suggestion</th>
              <th className="py-1 font-normal">Cover</th>
            </tr>
          </thead>
          <tbody>
            {inFmPositionOrder(fmPositions(slots, 'ip', config.fmCodes)).map((i) => {
              const s = slots[i]
              const f = fits[i]
              const tip =
                tips.find((t) => t.slot === i && t.kind === 'role') ??
                tips.find((t) => t.slot === i)
              const c = cover[i]
              return (
                <tr key={i} className="border-t border-border/50 align-middle">
                  <td className="py-1 pr-1">
                    <button
                      type="button"
                      aria-label={locked.has(i) ? 'Unlock' : 'Lock'}
                      onClick={() => onLock(i)}
                      className={clsx(
                        'grid size-8 place-items-center rounded-md',
                        locked.has(i) ? 'text-accent' : 'text-muted hover:text-text',
                      )}
                    >
                      {locked.has(i) ? (
                        <Lock className="size-3.5" aria-hidden />
                      ) : (
                        <LockOpen className="size-3.5" aria-hidden />
                      )}
                    </button>
                  </td>
                  <td className="py-1 pr-2 text-muted">{s.position ?? '?'}</td>
                  <td className="py-1 pr-2 text-xs whitespace-nowrap text-muted">
                    {roleName(s.role)}
                    {s.roleOop ? ` / ${roleName(s.roleOop)}` : ''}
                  </td>
                  <td className="py-1 pr-2 whitespace-nowrap">
                    {f.player ? shortName(f.player) : <span className="text-muted">–</span>}
                    {f.outOfPosition && (
                      <span className="ml-1 text-xs text-amber-300" title="Not his position">
                        out of position
                      </span>
                    )}
                  </td>
                  <td
                    className={clsx(
                      'py-1 pr-2 text-right font-semibold tabular-nums',
                      f.score !== null && scoreTextColor(f.score),
                    )}
                  >
                    {f.score ?? '–'}
                  </td>
                  <td className="py-1 pr-2 text-xs">
                    {tip && (
                      <button
                        type="button"
                        onClick={() =>
                          onSlots(
                            tip.kind === 'role'
                              ? slots.map((x, j) => (j === i ? { ...x, role: tip.value } : x))
                              : withPlayer(slots, i, tip.value),
                          )
                        }
                        className="text-left text-accent hover:underline"
                        title="Apply"
                      >
                        {tip.kind === 'role' ? 'Role: ' : 'Player: '}
                        {tip.label} ({tip.from ?? '–'} → {tip.to})
                        {tip.swapGain !== undefined &&
                          ` · swaps${f.player ? ` with ${shortName(f.player)}` : ''}, +${tip.swapGain} both slots`}
                      </button>
                    )}
                  </td>
                  <td className="py-1 text-xs whitespace-nowrap text-muted">
                    {c ? (
                      <>
                        {shortName(c.player)}{' '}
                        <span className={clsx('font-semibold', scoreTextColor(c.score))}>
                          {c.score}
                        </span>
                      </>
                    ) : (
                      <span className="text-amber-300">none</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

/** Colours of the starter, 1st and 2nd replacement in the comparison. */
const SLOT_COLOURS = ['#4aa3ff', '#f5a623', '#c084fc']

/**
 * The position's starter and his replacements side by side, laid out like FM's attribute
 * screen (Technical, Mental, Physical columns), each attribute with one value per player: the
 * best marked ▲, all the same =. The role's key and preferred attributes are marked. With only
 * a starter it is his attribute screen.
 */
export function SlotCompare({
  slot,
  slots,
  index,
  squad,
  role,
}: {
  slot: TacticSlot
  slots: TacticSlot[]
  index: number
  squad: PlayerRow[]
  role: RoleDef | null
}) {
  const config = useConfig()
  const ctx = { roles: config.roles, weights: config.roleWeights, fmCodes: config.fmCodes }
  const byId = new Map(squad.map((p) => [p.id, p]))
  const cols = [
    { label: 'Starter', id: slot.player ?? null, colour: SLOT_COLOURS[0] },
    ...backupsOf(slots[index] ?? slot).map((id, k) => ({
      label: k === 0 ? '1st' : '2nd',
      id,
      colour: SLOT_COLOURS[k + 1],
    })),
  ]
    .map((c) => ({ ...c, p: c.id ? (byId.get(c.id) ?? null) : null }))
    .filter((c): c is typeof c & { p: PlayerRow } => !!c.p)
  if (!cols.length)
    return <p className="text-sm text-muted">Pick a player or a replacement to see them here.</p>
  const pos = slot.position
  return (
    <div className="grid gap-3">
      {/* Who is in which column, with fit and FM rating at the position */}
      <ul className="grid gap-1">
        {cols.map((c) => {
          const fit = slotScore(c.p, slot, ctx)
          const rated = positionRating(c.p, pos)
          return (
            <li key={c.label} className="flex items-center gap-2 text-sm">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: c.colour }}
              />
              <span className="w-12 shrink-0 text-xs text-muted">{c.label}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{c.p.name}</span>
              <span className="text-xs text-muted">
                {rated !== null ? `rated ${rated}` : playsPosition(c.p, pos) ? 'plays here' : ''}
              </span>
              <span
                className={clsx(
                  'w-8 text-right font-semibold tabular-nums',
                  fit !== null && scoreTextColor(fit),
                )}
                title="Fit for this slot (0–100)"
              >
                {fit ?? '–'}
              </span>
            </li>
          )
        })}
      </ul>
      <AttributeGrid
        players={cols.map((c) => ({ key: c.label, colour: c.colour, p: c.p }))}
        goalkeepers={pos === 'GK'}
        role={role}
      />
    </div>
  )
}

/** The 1st and 2nd replacement of a position, in its pop-up on the pitch. */
export function BackupPicker({
  index,
  slots,
  squad,
  onChange,
}: {
  index: number
  slots: TacticSlot[]
  squad: PlayerRow[]
  onChange: (backups: (string | null)[]) => void
}) {
  const config = useConfig()
  const ctx = { roles: config.roles, weights: config.roleWeights, fmCodes: config.fmCodes }
  const slot = slots[index]
  const xi = new Set(slots.map((s) => s.player).filter(Boolean))
  const backups = backupsOf(slot)
  const byId = new Map(squad.map((p) => [p.id, p]))
  // Players who can play here first, best fit first
  const options = squad
    .filter((p) => p.id !== slot.player)
    .map((p) => ({ p, score: slotScore(p, slot, ctx), plays: playsPosition(p, slot.position) }))
    .sort((a, b) => Number(b.plays) - Number(a.plays) || (b.score ?? -1) - (a.score ?? -1))
  const label = (o: (typeof options)[number]) =>
    `${shortName(o.p)} · ${o.score ?? '–'}${injured(o.p) ? ' · injured' : ''}${xi.has(o.p.id) ? ' · in the XI' : ''}`
  const suggest = () => {
    const cleared = slots.map((s, j) => (j === index ? { ...s, backups: [] } : s))
    onChange(suggestBackups(cleared, squad, ctx, (p) => !injured(p))[index])
  }
  const problems = backupProblems(slot, slots, squad)
  return (
    <div className="grid gap-1">
      <div className="flex items-start gap-1">
        <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-2">
          {backups.map((b, k) => (
            <ClearableSelect
              key={k}
              label={`${k === 0 ? '1st' : '2nd'} replacement`}
              value={b ?? ''}
              onChange={(v) => onChange(backups.map((x, j) => (j === k ? v : x)))}
            >
              <option value="">{k === 0 ? '1st replacement' : '2nd replacement'}</option>
              {b && !byId.has(b) && <option value={b}>(not in the list)</option>}
              <optgroup label="Plays the position">
                {options
                  .filter((o) => o.plays)
                  .map((o) => (
                    <option key={o.p.id} value={o.p.id} disabled={xi.has(o.p.id)}>
                      {label(o)}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Others">
                {options
                  .filter((o) => !o.plays)
                  .map((o) => (
                    <option key={o.p.id} value={o.p.id} disabled={xi.has(o.p.id)}>
                      {label(o)}
                    </option>
                  ))}
              </optgroup>
            </ClearableSelect>
          ))}
        </div>
        <button
          type="button"
          onClick={suggest}
          title="Suggest replacements"
          aria-label="Suggest replacements"
          className="grid size-11 shrink-0 place-items-center rounded-lg border border-border text-muted hover:bg-surface-2 hover:text-text"
        >
          <Wand2 className="size-4" aria-hidden />
        </button>
      </div>
      {problems.length > 0 && <p className="text-xs text-amber-300">{problems.join(' · ')}</p>}
    </div>
  )
}
