import { clsx } from 'clsx'
import type { PlayerRow } from '../../data/db'
import { useConfig } from '../../lib/config'
import { slotScore, type FitContext } from '../../tactics/analysis'
import { fmPositions, rolesAt, shapeOf } from '../../tactics/fm'
import { POSITION_TEXT } from '../../tactics/positions'
import type { TacticSlot } from '../../tactics/types'
import { field } from './shared'

export const Tag = ({ fm }: { fm: boolean }) => (
  <span
    className={clsx(
      'rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase',
      fm ? 'bg-accent/15 text-accent' : 'bg-amber-400/15 text-amber-300',
    )}
  >
    {fm ? 'FM27 data' : 'Rule of thumb'}
  </span>
)

export function Tip({
  on,
  onToggle,
  title,
  text,
}: {
  on: boolean
  onToggle: (on: boolean) => void
  title: string
  text: string
}) {
  return (
    <li className="rounded-lg border border-border p-2.5">
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-0.5 size-5 shrink-0"
          checked={on}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <span className="min-w-0">
          <span className={clsx('block text-sm font-semibold', !on && 'text-muted line-through')}>
            {title}
          </span>
          <span className="block text-xs text-muted">{text}</span>
        </span>
      </label>
    </li>
  )
}

/** A role for the slot in one phase: the roles FM offers at its position, with the player's fit. */
export function RolePick({
  label,
  phase,
  slots,
  index,
  player,
  preferred,
  onChange,
}: {
  label: string
  phase: 'ip' | 'oop'
  slots: TacticSlot[]
  index: number
  player: PlayerRow | null
  preferred: Set<string>
  onChange: (role: string | null) => void
}) {
  const config = useConfig()
  const ctx: FitContext = { roles: config.roles, weights: config.roleWeights }
  const slot = slots[index]
  const at = fmPositions(slots, phase, config.fmCodes)[index]
  const options = rolesAt(config.roles, phase, at, shapeOf(slots, phase), (p) => POSITION_TEXT[p])
    .map((r) => {
      const trial: TacticSlot =
        phase === 'ip'
          ? { ...slot, role: r.id, roleOop: null }
          : { ...slot, role: null, roleOop: r.id }
      return { r, sc: player ? slotScore(player, trial, ctx) : null }
    })
    .sort((a, b) => (b.sc ?? 0) - (a.sc ?? 0))
  const value = (phase === 'ip' ? slot.role : slot.roleOop) ?? ''
  return (
    <label className="grid gap-0.5">
      <span className="text-xs text-muted md:hidden">{label}</span>
      <select
        aria-label={`${label} role`}
        title={label}
        value={value}
        onChange={(e) => onChange(e.target.value || null)}
        className={field}
      >
        <option value="">{label}: no role</option>
        {value && !options.some((o) => o.r.id === value) && (
          <option value={value}>{config.roles.find((r) => r.id === value)?.name ?? value}</option>
        )}
        {options.map(({ r, sc }) => (
          <option key={r.id} value={r.id}>
            {preferred.has(r.id) ? '★ ' : ''}
            {r.name} · {sc ?? '–'}
          </option>
        ))}
      </select>
    </label>
  )
}
