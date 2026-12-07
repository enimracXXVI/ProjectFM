import type { TacticRow } from '../../tactics/types'
import { FM_GRID } from '../../tactics/fm'
import { shortName } from '../../lib/names'
import { BriefingSection } from './Briefing'
import { PositionPopup } from './PositionPopup'
import { SquadFit, BackupPicker } from './SquadFit'

/** Which sections of the tactic page are open, kept in this browser. */
import { useTacticEditor } from './useTacticEditor'
import { EditorPitch } from './EditorPitch'
import { TacticSection } from './TacticSection'
import { InstructionsSection } from './InstructionsSection'

export function TacticEditor({ tactic }: { tactic: TacticRow }) {
  const s = useTacticEditor(tactic)
  const {
    config,
    youth,
    setYouth,
    squad,
    form,
    setForm,
    locked,
    setLocked,
    active,
    setActive,
    phase,
    team,
    setSlot,
    swap,
    playerOf,
    atFm,
    move,
    rolesFor,
    used,
    bestPick,
    open,
    setOpen,
    rightRef,
  } = s

  return (
    <div className="grid gap-4 lg:grid-cols-[26rem_minmax(0,1fr)]">
      {/* Phones: the pitch fills the card, the phase tabs and undo / redo are its top strip */}
      <EditorPitch s={s} />

      <div ref={rightRef} className="grid min-w-0 scroll-mt-4 content-start gap-4">
        {active !== null && form.slots[active] ? (
          <PositionPopup
            key={`${active}-${phase}`}
            slot={form.slots[active]}
            phase={phase}
            roles={rolesFor(active)}
            fmPosition={atFm[active]}
            squad={squad}
            used={used}
            spots={config.fmCodes.positions
              .filter((f) => FM_GRID[f.id] && (active === 0) === (f.id === 'GK'))
              .map((f) => {
                const k = atFm.findIndex((a) => a?.id === f.id)
                const who = k >= 0 ? playerOf(form.slots[k]) : null
                return { id: f.id, taken: k < 0 ? null : who ? shortName(who) : f.id }
              })}
            onPlace={(id) => {
              const k = atFm.findIndex((a) => a?.id === id)
              if (k === active) return
              if (k >= 0) return swap(active, k)
              const f = config.fmCodes.positions.find((x) => x.id === id)
              if (f) move(active, f)
            }}
            onChange={(patch) => setSlot(active, patch)}
            onClose={() => setActive(null)}
            slots={form.slots}
            index={active}
            replacements={
              <BackupPicker
                index={active}
                slots={form.slots}
                squad={squad}
                onChange={(backups) => setSlot(active, { backups })}
              />
            }
          />
        ) : (
          <>
            <TacticSection s={s} />
            <InstructionsSection s={s} />
            <BriefingSection
              tactic={{ ...form, instructions: { team } }}
              squad={squad}
              open={open.brief}
              onToggle={() => setOpen({ ...open, brief: !open.brief })}
            />
            <SquadFit
              slots={form.slots}
              squad={squad}
              locked={locked}
              youth={youth}
              onYouth={setYouth}
              onLock={(i) => {
                const n = new Set(locked)
                if (n.has(i)) n.delete(i)
                else n.add(i)
                setLocked(n)
              }}
              onSlots={(slots) => setForm({ ...form, slots })}
              best={bestPick}
              open={open.fit}
              onToggle={() => setOpen({ ...open, fit: !open.fit })}
            />
          </>
        )}
      </div>
    </div>
  )
}
