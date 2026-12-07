import { clsx } from 'clsx'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useConfig } from '../../lib/config'
import type { TacticSlot } from '../../tactics/types'
import { matchRoles, type TacticalStyle } from '../../tactics/styles'
import { tacticComplexity } from '../../tactics/complexity'

/** FM's description of a tactical style, and whether the tactic still matches it. */
export function StyleInfo({
  style,
  current,
  slots,
}: {
  style: TacticalStyle
  current: string | null
  slots: TacticSlot[]
}) {
  const config = useConfig()
  const [open, setOpen] = useState(false)
  // FM's preferred roles for the style, and which the tactic uses
  const used = new Set(slots.flatMap((s) => [s.role, s.roleOop]).filter(Boolean))
  const preferred = matchRoles(style, config.roles)
  return (
    <div className="grid gap-1 rounded-lg border border-border bg-surface-2/50 px-2 text-xs">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-[2.6rem] items-center gap-1 text-left"
      >
        <span className="font-semibold">{current ?? style.name}</span>
        {style.summary.length > 0 && (
          <span className="min-w-0 flex-1 truncate text-muted">· {style.summary.join(' · ')}</span>
        )}
        <ChevronDown
          className={clsx('size-3.5 shrink-0 text-muted', !open && '-rotate-90')}
          aria-hidden
        />
      </button>
      {current !== style.name && (
        <p className="text-amber-300">
          Mentality or instructions changed from FM&apos;s {style.name}: FM calls it {current}.
        </p>
      )}
      {open && (
        <>
          {style.about && <p>{style.about}</p>}
          {style.features.length > 0 && (
            <p>
              <span className="text-muted">Features of play: </span>
              {style.features.join(', ')}
            </p>
          )}
          {style.favoured.length > 0 && (
            <p>
              <span className="text-muted">Favoured attributes: </span>
              {style.favoured.join(', ')}
            </p>
          )}
          {preferred.length > 0 && (
            <div>
              <span className="text-muted">Preferred roles (FM&apos;s style data): </span>
              <ul className="mt-0.5 flex flex-wrap gap-1">
                {preferred.map((p) => {
                  const inUse = p.roles.some((r) => used.has(r.id))
                  return (
                    <li
                      key={p.name}
                      title={
                        p.roles.length
                          ? inUse
                            ? 'Used in this tactic'
                            : 'Not used in this tactic'
                          : 'A role from older FMs: FM27 has no role of this name'
                      }
                      className={clsx(
                        'rounded-full border px-2 py-0.5',
                        inUse
                          ? 'border-accent bg-accent/15 text-accent'
                          : p.roles.length
                            ? 'border-border'
                            : 'border-dashed border-border text-muted',
                      )}
                    >
                      {inUse && '✓ '}
                      {p.name}
                    </li>
                  )
                })}
              </ul>
              {preferred.some((p) => !p.roles.length) && (
                <p className="mt-0.5 text-muted">
                  Dashed: names from older FMs that FM27 has no role for.
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** "Passing risk: Take more risks" reads as "Passing risk (Take more risks)". */
const plainItem = (label: string) => {
  const i = label.indexOf(': ')
  return i < 0 ? label : `${label.slice(0, i)} (${label.slice(i + 2)})`
}

/** FM's complexity points for the tactic, with what costs most. */
export function ComplexityInfo({ slots, team }: { slots: TacticSlot[]; team: number[] }) {
  const config = useConfig()
  const [open, setOpen] = useState(false)
  const c = tacticComplexity(slots, team, config)
  const heavy = c.players.flatMap((p) => p.items.filter((x) => x.points >= 3)).map((x) => x.label)
  return (
    <div className="grid content-start gap-1 rounded-lg border border-border bg-surface-2/50 px-2 pb-px text-xs">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-[calc(2.75rem-3px)] items-center gap-1 text-left"
      >
        <span className="font-semibold">Complexity</span>
        {heavy.length > 0 && (
          <span
            className="grid size-4 shrink-0 place-items-center rounded-full bg-amber-400/20 text-[10px] font-bold text-amber-300"
            title="Has instructions that are hard to learn: open for details"
          >
            !
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-muted">
          · team {c.team.points}/{c.team.max} · players {c.playerAverage.toFixed(1)}/{c.playerMax}{' '}
          on average
        </span>
        <ChevronDown
          className={clsx('size-3.5 shrink-0 text-muted', !open && '-rotate-90')}
          aria-hidden
        />
      </button>
      {open && (
        <>
          {heavy.length > 0 && (
            <p className="text-amber-300">
              Hardest to learn (3 points each): {[...new Set(heavy)].map(plainItem).join(', ')}
            </p>
          )}
          <p className="text-muted">
            FM&apos;s points from its match data: more points take longer for the squad to learn.
            FM&apos;s own badge also weighs your players and the opponent.
          </p>
          <ul className="grid gap-0.5">
            {[...c.team.items]
              .sort((a, b) => b.points - a.points)
              .map((x) => (
                <li key={x.label} className="flex justify-between gap-2">
                  <span>{plainItem(x.label)}</span>
                  <span className="tabular-nums">{x.points}</span>
                </li>
              ))}
          </ul>
          <ul className="grid gap-0.5 border-t border-border pt-1 pb-2">
            {c.players.map((p) => (
              <li key={p.slot} className="flex justify-between gap-2">
                <span className="truncate">
                  {slots[p.slot].position ?? '?'}:{' '}
                  {p.items.map((x) => plainItem(x.label)).join(', ') || '–'}
                </span>
                <span className="tabular-nums">{p.points}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
