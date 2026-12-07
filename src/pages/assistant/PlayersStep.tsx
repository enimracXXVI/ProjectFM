import { Card } from '../../components/ui'
import { slotPosition } from '../../tactics/assistant'
import { fmPositions, inFmPositionOrder } from '../../tactics/fm'
import { next, toggle } from './shared'
import { Tag, Tip } from './parts'
import type { Assistant } from './useTacticAssistant'

export function PlayersStep({ a }: { a: Assistant }) {
  const {
    config,
    setStep,
    pick,
    slots,
    offPlayer,
    setOffPlayer,
    playerTips,
    tipKey,
    byId,
    roleName,
  } = a
  if (!pick) return null
  return (
    <Card className="grid gap-3">
      <h2 className="flex items-center gap-2 font-semibold">
        Player instructions <Tag fm={false} />
      </h2>
      {playerTips.length === 0 ? (
        <p className="text-sm text-muted">Nothing to suggest for this XI.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {inFmPositionOrder(fmPositions(slots, 'ip', config.fmCodes)).map((i) => {
            const s = slots[i]
            const tips = playerTips.filter((t) => t.slot === i)
            if (!tips.length) return null
            return (
              <section key={i} className="grid content-start gap-1.5">
                <h3 className="text-sm font-semibold">
                  {byId(s.player)?.name}{' '}
                  <span className="font-normal text-muted">
                    {slotPosition(s)} · {roleName(s.role)}/{roleName(s.roleOop)}
                  </span>
                </h3>
                <ul className="grid gap-1.5">
                  {tips.map((t) => (
                    <Tip
                      key={tipKey(t)}
                      on={!offPlayer.has(tipKey(t))}
                      onToggle={(on) => setOffPlayer(toggle(offPlayer, tipKey(t), !on))}
                      title={`${t.instruction}: ${t.to}`}
                      text={t.why}
                    />
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
      <div className="flex justify-end">
        <button type="button" onClick={() => setStep('save')} className={next}>
          Next: save
        </button>
      </div>
    </Card>
  )
}
