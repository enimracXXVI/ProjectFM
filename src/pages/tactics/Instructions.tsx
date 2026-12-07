import { type RoleDef } from '../../data/roles'
import { useConfig } from '../../lib/config'
import { InstructionCard } from '../../components/InstructionCard'
import type { TacticSlot } from '../../tactics/types'
import {
  choose,
  chosen,
  conflictsIn,
  playerChoices,
  type FmPosition,
  DEFAULT_FM_CODES,
} from '../../tactics/fm'
import { field } from './parts'

export type Phase = 'ip' | 'oop'

/**
 * Player instructions FM offers for the slot's role at its position, one card each. Those the
 * role always does, or cannot change, are locked as in FM.
 */
export function PlayerInstructions({
  slot,
  phase,
  role,
  fmPosition,
  onChange,
}: {
  slot: TacticSlot
  phase: Phase
  role: RoleDef | null
  fmPosition: FmPosition | null
  onChange: (patch: Partial<TacticSlot>) => void
}) {
  const config = useConfig()
  const codes = (phase === 'ip' ? slot.pi : slot.piOop) ?? []
  const defs = config.playerInstructions.filter((d) => d.phase === phase)
  const set = (next: number[]) => onChange(phase === 'ip' ? { pi: next } : { piOop: next })
  if (!role) return <p className="text-sm text-muted">Pick a role first.</p>
  const all = defs.map((d) => ({ d, ...playerChoices(d, role, fmPosition) }))
  if (!all.some((r) => r.options.length > 1 || r.forced))
    return (
      <p className="text-xs text-muted">
        No player instructions for {role.name} here (Settings &gt; Roles sets them).
      </p>
    )
  const markTarget = all.some(({ d }) => {
    const c = chosen(d, codes)
    return c?.target === 'position' && c.code !== 0
  })
  return (
    <section className="grid gap-2">
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-2">
        {all.map(({ d, options, forced }) => {
          const locked = !forced && options.length <= 1
          // Standard (no instruction) first, then FM's options in its order
          const shown = locked
            ? d.options.filter((o) => o.code === 0).slice(0, 1)
            : [...options].sort((a, b) => Number(b.code === 0) - Number(a.code === 0))
          const value = forced ? options[0].code : (chosen(d, codes)?.code ?? 0)
          return (
            <li key={d.name}>
              <InstructionCard
                def={d}
                value={value}
                options={shown}
                disabled={forced || locked}
                note={
                  forced
                    ? `${role.name} always does this`
                    : locked
                      ? `${role.name} decides this: FM does not let you change it`
                      : undefined
                }
                onChange={(code) => set(choose(d, codes, code))}
              />
            </li>
          )
        })}
      </ul>
      {markTarget && phase === 'oop' && (
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Opposition position to mark</span>
          <select
            value={slot.markOop ?? ''}
            onChange={(e) => onChange({ markOop: e.target.value || null })}
            className={field}
          >
            <option value="">Pick a position…</option>
            {config.fmCodes.positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  )
}

/** Team instructions for one phase: every instruction FM has, with its options. */
export function InstructionsEditor({
  phase,
  codes,
  onChange,
}: {
  phase: Phase
  codes: number[]
  onChange: (codes: number[]) => void
}) {
  const config = useConfig()
  const defs = config.teamInstructions.filter((d) => d.phase === phase)
  const conflicts = conflictsIn(codes, config.teamInstructions, config.fmCodes)
  // Codes no team instruction in Settings has (FM's styles set some that FM never shows)
  const hidden = codes.filter(
    (c) => !config.teamInstructions.some((d) => d.options.some((o) => o.code === c)),
  )
  return (
    <section className="grid gap-2">
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-2">
        {defs.map((d) => (
          <li key={d.name}>
            <InstructionCard
              def={d}
              value={chosen(d, codes)?.code ?? 0}
              defaultCode={d.default ?? 0}
              onChange={(code) => onChange(choose(d, codes, code))}
            />
          </li>
        ))}
      </ul>
      {conflicts.map((c) => (
        <p key={c} className="text-xs text-amber-300">
          FM does not allow {c} together.
        </p>
      ))}
      {phase === 'ip' && hidden.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span>
            Also carries codes no FM27 instruction screen shows (FM&apos;s styles set them and FM
            keeps them when it saves; FM27&apos;s own option table has no option for most):{' '}
            {hidden
              .map((c) => {
                const name = (config.fmCodes.hiddenTeamCodes ?? DEFAULT_FM_CODES.hiddenTeamCodes)?.[
                  String(c)
                ]
                return name ? `${name} [${c}]` : `code ${c}`
              })
              .join(', ')}
            .
          </span>
          <button
            type="button"
            onClick={() => onChange(codes.filter((c) => !hidden.includes(c)))}
            className="font-semibold text-accent"
          >
            Clear
          </button>
        </p>
      )}
    </section>
  )
}
