import { clsx } from 'clsx'
import { Card } from '../../components/ui'
import { scoreTextColor } from '../../lib/attributes'
import { shortName } from '../../lib/names'
import { fmPositions, inFmPositionOrder } from '../../tactics/fm'
import { Tag } from './parts'
import type { Assistant } from './useTacticAssistant'

export function ShapeStep({ a }: { a: Assistant }) {
  const { config, idea, built, choose, byId, roleName } = a
  if (!(built && idea)) return null
  return (
    <Card>
      <h2 className="mb-1 flex items-center gap-2 font-semibold">
        Which shape for {idea.name}? <Tag fm={false} />
      </h2>
      <ul className="grid gap-2">
        {built.map((b) => (
          <li key={b.shape.key}>
            <button
              type="button"
              onClick={() => choose(b)}
              className="grid w-full gap-2 card p-3 text-left hover:border-accent"
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{b.shape.label}</span>
                <span className="flex items-center gap-3 text-sm tabular-nums">
                  {b.outOfPosition > 0 && (
                    <span className="text-amber-300">{b.outOfPosition} out of position</span>
                  )}
                  <span title="Average fit of the best bench player for each position">
                    Bench {b.depth}
                  </span>
                  {b.ideaMatch !== null && (
                    <span className={clsx('font-semibold', scoreTextColor(b.ideaMatch))}>
                      Idea {b.ideaMatch}
                    </span>
                  )}
                  <span className={clsx('font-semibold', scoreTextColor(b.fit))}>Fit {b.fit}</span>
                </span>
              </span>
              <span className="flex flex-wrap gap-1">
                {inFmPositionOrder(fmPositions(b.slots, 'ip', config.fmCodes)).map((i) => {
                  const s = b.slots[i]
                  const p = byId(s.player)
                  const sc = b.picks[i].score
                  return (
                    <span
                      key={i}
                      className={clsx(
                        'rounded-md border px-1.5 py-0.5 text-xs',
                        b.picks[i].outOfPosition ? 'border-amber-400/60' : 'border-border',
                      )}
                    >
                      <span className="text-muted">{s.position}</span> {p ? shortName(p) : '–'}{' '}
                      <span className="text-muted">
                        {roleName(s.role)}/{roleName(s.roleOop)}
                      </span>{' '}
                      {sc !== null && (
                        <span className={clsx('font-semibold', scoreTextColor(sc))}>{sc}</span>
                      )}
                    </span>
                  )
                })}
              </span>
              {b.changes.length > 0 && (
                <span className="grid gap-0.5 text-xs text-muted">
                  {b.changes.map((x) => (
                    <span key={x}>{x}</span>
                  ))}
                </span>
              )}
              {b.leftOut.length > 0 && (
                <span className="text-xs text-muted">
                  Leaves out:{' '}
                  {b.leftOut
                    .map((x) => `${x.player.name} (best role ${Math.round(x.score)})`)
                    .join(', ')}
                </span>
              )}
              {[...b.unpaired, ...b.warnings].map((w) => (
                <span key={w} className="text-xs text-amber-300">
                  {w}
                </span>
              ))}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
