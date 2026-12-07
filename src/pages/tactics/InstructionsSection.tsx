import { clsx } from 'clsx'
import { roleIdOf, inFmPositionOrder } from '../../tactics/fm'
import { shortName } from '../../lib/names'
import { Section } from './parts'
import { PlayerInstructions, InstructionsEditor } from './Instructions'

/** Which sections of the tactic page are open, kept in this browser. */

import type { TacticEditorState } from './useTacticEditor'

export function InstructionsSection({ s }: { s: TacticEditorState }) {
  const {
    form,
    phase,
    team,
    setTeam,
    setSlot,
    playerOf,
    positions,
    atFm,
    rolesFor,
    open,
    setOpen,
    panel,
    setPanel,
    piSlot,
    setPiSlot,
  } = s
  return (
    <Section
      title="Instructions"
      open={open.instr}
      onToggle={() => setOpen({ ...open, instr: !open.instr })}
    >
      <div className="flex flex-wrap items-center gap-2" role="tablist">
        {(
          [
            ['team', 'Team instructions'],
            ['player', 'Player instructions'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={panel === k}
            onClick={() => setPanel(k)}
            className={clsx(
              'min-h-9 rounded-md px-3 text-xs font-bold tracking-wide uppercase',
              panel === k ? 'bg-text text-bg' : 'border border-border text-muted hover:text-text',
            )}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted">
          {phase === 'ip' ? 'In possession' : 'Out of possession'} (switch above the pitch)
        </span>
      </div>
      {panel === 'team' ? (
        <InstructionsEditor phase={phase} codes={team} onChange={setTeam} />
      ) : (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-1.5" aria-label="Position">
            {inFmPositionOrder(atFm).map((i) => {
              const p = playerOf(form.slots[i])
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={piSlot === i}
                  onClick={() => setPiSlot(i)}
                  className={clsx(
                    'min-h-9 rounded-md border px-2 text-xs',
                    piSlot === i
                      ? 'border-accent bg-accent/10 text-text'
                      : 'border-border text-muted hover:text-text',
                  )}
                >
                  <span className="font-semibold">{atFm[i]?.id ?? positions[i] ?? '?'}</span>{' '}
                  {p ? shortName(p) : '–'}
                </button>
              )
            })}
          </div>
          {form.slots[piSlot] && (
            <PlayerInstructions
              key={`${piSlot}-${phase}`}
              slot={form.slots[piSlot]}
              phase={phase}
              role={
                rolesFor(piSlot).find((r) => r.id === roleIdOf(form.slots[piSlot], phase)) ?? null
              }
              fmPosition={atFm[piSlot]}
              onChange={(patch) => setSlot(piSlot, patch)}
            />
          )}
        </div>
      )}
    </Section>
  )
}
