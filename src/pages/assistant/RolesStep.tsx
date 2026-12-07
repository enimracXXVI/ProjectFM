import { clsx } from 'clsx'
import { Card } from '../../components/ui'
import { scoreTextColor } from '../../lib/attributes'
import { canPlay, positionRating, slotScore, withPlayer } from '../../tactics/analysis'
import { slotPosition } from '../../tactics/assistant'
import { fmPositions, inFmPositionOrder } from '../../tactics/fm'
import { POSITION_TEXT } from '../../tactics/positions'
import { field, next } from './shared'
import { Tag, RolePick } from './parts'
import type { Assistant } from './useTacticAssistant'

export function RolesStep({ a }: { a: Assistant }) {
  const {
    config,
    squad,
    ctx,
    setStep,
    pick,
    slots,
    setSlots,
    preferred,
    grade,
    warnings,
    unpaired,
    setSlot,
    byId,
  } = a
  if (!pick) return null
  return (
    <Card>
      <h2 className="mb-1 flex flex-wrap items-center gap-2 font-semibold">
        Players and roles <Tag fm />
        {grade.team !== null && (
          <span className={clsx('ml-auto tabular-nums', scoreTextColor(grade.team))}>
            Team fit {grade.team}
          </span>
        )}
      </h2>
      {(warnings.length > 0 || unpaired.length > 0) && (
        <ul className="mb-3 grid gap-1 rounded-lg border border-amber-400/40 p-2 text-sm text-amber-200">
          {unpaired.map((w) => (
            <li key={w}>{w}</li>
          ))}
          {warnings.map((w) => (
            <li key={w}>FM warns: {w}</li>
          ))}
        </ul>
      )}
      <div className="grid gap-2">
        <div className="hidden gap-2 px-2 text-xs text-muted md:grid md:grid-cols-[5rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_3rem]">
          <span>Position</span>
          <span>Player</span>
          <span>In possession</span>
          <span>Out of possession</span>
          <span className="text-right">Fit</span>
        </div>
        {inFmPositionOrder(fmPositions(slots, 'ip', config.fmCodes)).map((i) => {
          const s = slots[i]
          const player = byId(s.player)
          const fit = player ? slotScore(player, s, ctx) : null
          return (
            <div
              key={i}
              className="grid items-center gap-2 rounded-lg border border-border p-2 md:grid-cols-[5rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_3rem]"
            >
              <span className="text-sm font-semibold">
                {slotPosition(s)}
                {s.positionOop && s.positionOop !== s.position && (
                  <span className="block text-xs font-normal text-muted">
                    {POSITION_TEXT[s.positionOop]} out
                  </span>
                )}
              </span>
              <label className="grid gap-0.5">
                <span className="text-xs text-muted md:hidden">Player</span>
                <select
                  aria-label={`Player at ${slotPosition(s)}`}
                  value={s.player ?? ''}
                  onChange={(e) => setSlots(withPlayer(slots, i, e.target.value || null))}
                  className={field}
                >
                  <option value="">No player</option>
                  {[...squad]
                    .map((p) => ({
                      p,
                      sc: slotScore(p, s, ctx),
                      ok: canPlay(p, s.position, config.positionMin),
                      rating: positionRating(p, s.position),
                    }))
                    .sort((a, b) => Number(b.ok) - Number(a.ok) || (b.sc ?? 0) - (a.sc ?? 0))
                    .map(({ p, sc, ok, rating }) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {sc ?? '–'}
                        {rating !== null ? ` · rated ${rating}` : ''}
                        {ok ? '' : ' (out of position)'}
                        {slots.some((x, j) => j !== i && x.player === p.id)
                          ? ' (in XI: swaps)'
                          : ''}
                      </option>
                    ))}
                </select>
              </label>
              <RolePick
                label="In possession"
                phase="ip"
                slots={slots}
                index={i}
                player={player}
                preferred={preferred}
                onChange={(role) => setSlot(i, { role })}
              />
              <RolePick
                label="Out of possession"
                phase="oop"
                slots={slots}
                index={i}
                player={player}
                preferred={preferred}
                onChange={(roleOop) => setSlot(i, { roleOop })}
              />
              <span
                className={clsx(
                  'text-right font-semibold tabular-nums',
                  fit !== null && scoreTextColor(fit),
                )}
              >
                {fit ?? '–'}
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex justify-end">
        <button type="button" onClick={() => setStep('team')} className={next}>
          Next: team instructions
        </button>
      </div>
    </Card>
  )
}
