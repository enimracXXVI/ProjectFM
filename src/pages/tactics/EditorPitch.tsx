import { clsx } from 'clsx'
import { Redo2, Undo2 } from 'lucide-react'
import { Fragment } from 'react'
import { Card } from '../../components/ui'
import { roleShort } from '../../data/roles'
import { scoreTextColor } from '../../lib/attributes'
import { roleScore } from '../../lib/roleFit'
import { FM_GRID } from '../../tactics/fm'
import { shortName } from '../../lib/names'
import { positionTone } from '../../components/positionTone'
import { PitchScore } from './parts'
import { cellFromPlace, gridCell, nameSize } from './pitch'
import { backupProblems, backupsOf } from './backups'

/** Which sections of the tactic page are open, kept in this browser. */

import type { TacticEditorState } from './useTacticEditor'

export function EditorPitch({ s }: { s: TacticEditorState }) {
  const {
    config,
    squad,
    form,
    past,
    future,
    undo,
    redo,
    dragFrom,
    setDragFrom,
    active,
    setActive,
    phase,
    setPhase,
    swap,
    roleOf,
    playerOf,
    positions,
    places,
    atFm,
    move,
    fitNow,
    fitBest,
    rightRef,
    setPiSlot,
  } = s
  return (
    <Card className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 overflow-hidden max-sm:gap-0 max-sm:p-0">
      <div className="flex items-center gap-1 max-sm:border-b max-sm:border-emerald-900/60 max-sm:bg-emerald-950/60 max-sm:p-1">
        <div
          className="flex flex-1 rounded-lg border border-border p-1 max-sm:border-emerald-900/60"
          role="tablist"
        >
          {(
            [
              ['ip', 'In possession'],
              ['oop', 'Out of possession'],
            ] as const
          ).map(([ph, label]) => (
            <button
              key={ph}
              type="button"
              role="tab"
              aria-selected={phase === ph}
              onClick={() => setPhase(ph)}
              className={clsx(
                'min-h-10 flex-1 rounded-md text-sm',
                phase === ph ? 'bg-surface-2 font-semibold' : 'text-muted',
              )}
            >
              <span className="sm:hidden">{ph === 'ip' ? 'In poss.' : 'Out of poss.'}</span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Undo"
          title="Undo"
          disabled={!past.length}
          onClick={undo}
          className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30"
        >
          <Undo2 className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Redo"
          title="Redo"
          disabled={!future.length}
          onClick={redo}
          className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30"
        >
          <Redo2 className="size-4" aria-hidden />
        </button>
      </div>
      {/* Pitch: attack at the top. FM's 6 x 5 grid of positions; each row is as tall as its
          tallest card, so cards never overlap and full names fit. */}
      <div className="relative mx-auto grid w-full max-w-md grid-cols-5 grid-rows-[repeat(6,minmax(4.5rem,auto))] gap-1 overflow-hidden rounded-xl border border-emerald-900/60 bg-emerald-950/40 p-1 max-sm:max-w-none max-sm:rounded-none max-sm:border-0">
        <div className="pointer-events-none absolute inset-x-[20%] top-0 h-[10%] border-x border-b border-emerald-800/50" />
        <div className="pointer-events-none absolute inset-x-[20%] bottom-0 h-[10%] border-x border-t border-emerald-800/50" />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-emerald-800/50" />
        {/* FM's free spots: drop a player here, or tap one after picking a player */}
        {config.fmCodes.positions
          .filter((f) => FM_GRID[f.id] && f.id !== 'GK' && !atFm.some((a) => a?.id === f.id))
          .map((f) => {
            const cell = gridCell(f.id)!
            const can = dragFrom !== null ? dragFrom !== 0 : active !== null && active !== 0
            return (
              <button
                key={f.id}
                type="button"
                aria-label={`Move to ${f.id}`}
                disabled={!can}
                onDragOver={(e) => dragFrom !== null && dragFrom !== 0 && e.preventDefault()}
                onDrop={() => {
                  if (dragFrom !== null) move(dragFrom, f)
                  setDragFrom(null)
                }}
                onClick={() => active !== null && move(active, f)}
                style={{ gridRow: cell.row, gridColumn: cell.col }}
                className={clsx(
                  'grid h-10 w-full place-items-center self-center rounded-lg border border-dashed text-xs transition-opacity',
                  can
                    ? 'border-emerald-400/70 text-emerald-300 hover:bg-emerald-400/15'
                    : 'border-emerald-800/50 text-transparent opacity-40',
                )}
              >
                {f.id}
              </button>
            )
          })}
        {form.slots.map((s, i) => {
          const p = playerOf(s)
          const role = roleOf(s)
          const score = p && role ? roleScore(p.attributes, role, config.roleWeights) : null
          const cell = gridCell(atFm[i]?.id) ?? cellFromPlace(places[i])
          return (
            <button
              key={i}
              type="button"
              draggable
              onDragStart={() => setDragFrom(i)}
              onDragEnd={() => setDragFrom(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFrom !== null) swap(dragFrom, i)
                setDragFrom(null)
              }}
              onClick={() => {
                setActive(active === i ? null : i)
                // On a phone the panel is under the pitch: bring it into view
                if (active !== i && window.matchMedia('(max-width: 1023px)').matches)
                  window.setTimeout(
                    () => rightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                    50,
                  )
                setPiSlot(i)
              }}
              style={{ gridRow: cell.row, gridColumn: cell.col }}
              className={clsx(
                'z-[1] min-w-0 self-center rounded-lg border bg-surface/95 px-0.5 py-1 text-center leading-tight shadow sm:px-1',
                active === i ? 'border-accent ring-2 ring-accent/50' : 'border-border',
                !positions[i] && 'border-amber-400',
                'border-t-[3px]',
                positionTone(atFm[i]?.id ?? positions[i]).border,
              )}
            >
              <span className="flex items-center justify-center gap-1 text-[10px] text-muted">
                <span
                  className={clsx(
                    'rounded px-1 font-semibold',
                    positionTone(atFm[i]?.id ?? positions[i]).pill,
                  )}
                >
                  {atFm[i]?.id ?? positions[i] ?? '?'}
                </span>
                {score !== null && (
                  <span className={clsx('font-semibold', scoreTextColor(score))}>{score}</span>
                )}
              </span>
              <span
                className={clsx('block truncate font-semibold', nameSize(p ? shortName(p) : ''))}
                title={p?.name}
              >
                {p ? shortName(p) : '–'}
              </span>
              <span className="block truncate text-[9px] text-muted">
                {role ? roleShort(role) : 'No role'}
              </span>
              <span
                className={clsx(
                  'mt-0.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-1 border-t border-border/60 pt-0.5 text-left text-[9px]',
                  backupProblems(s, form.slots, squad).length ? 'text-amber-300' : 'text-muted',
                )}
                title="Replacements"
              >
                {backupsOf(s).map((id, k) => {
                  const b = id ? squad.find((x) => x.id === id) : null
                  return (
                    <Fragment key={k}>
                      <span className="opacity-70">{k + 1}</span>
                      <span
                        className={clsx('truncate', !id && 'italic opacity-60')}
                        title={b?.name}
                      >
                        {id ? (b ? shortName(b) : '?') : 'Not selected'}
                      </span>
                    </Fragment>
                  )
                })}
              </span>
            </button>
          )
        })}
        <PitchScore className="bottom-1.5 left-1.5" label="Squad fit" value={fitNow} />
        <PitchScore className="right-1.5 bottom-1.5" label="Best XI" value={fitBest} />
      </div>
    </Card>
  )
}
