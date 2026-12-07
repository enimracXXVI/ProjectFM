import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import { CopyName } from '../CopyName'
import { ClubCrest, Face, Flag } from '../Pictures'
import { PositionPills } from '../PositionPills'

/**
 * A player's banner (squad and World pages): face, shirt number as a badge and a big faded
 * watermark, name, positions as pills, age, nation, club; `action` sits on the right.
 */
export function PlayerBanner({
  faceId,
  name,
  number,
  badge,
  sub,
  positions,
  age,
  nation,
  club,
  extra,
  action,
}: {
  faceId: number | null | undefined
  name: string
  number?: number | null
  /** Next to the name (status chip). */
  badge?: ReactNode
  /** Line under the name (full name). */
  sub?: ReactNode
  positions: string | null
  age: number | null | undefined
  nation: string | null | undefined
  club?: { id: number | null | undefined; name: string } | null
  /** More items on the details line. */
  extra?: ReactNode
  action?: ReactNode
}) {
  return (
    <section className="relative mb-4 overflow-hidden card p-4 sm:p-5">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgb(34_197_94/0.14),transparent_60%)]"
        aria-hidden
      />
      {number != null && (
        <span
          className="pointer-events-none absolute -top-6 right-24 text-[9rem] leading-none font-black text-white/[0.04] tabular-nums select-none sm:right-32 sm:text-[11rem]"
          aria-hidden
        >
          {number}
        </span>
      )}
      {/* Buttons in the top-right corner: only the name line leaves room for them, the lines
          under it use the card's full width */}
      {action && <div className="absolute top-4 right-4 z-[1] sm:top-5 sm:right-5">{action}</div>}
      {/* Phones: face and name side by side, the details line under both at full width;
          wider screens: everything beside the face */}
      <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 sm:grid-rows-[auto_auto]">
        <span className="relative shrink-0 sm:row-span-2">
          <span className="grid size-16 place-items-center overflow-hidden rounded-full bg-surface-2 ring-2 ring-accent/50 sm:size-24">
            <Face id={faceId} className="size-full object-cover" />
          </span>
          {number != null && (
            <span className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-lg bg-accent text-sm font-black text-slate-950 shadow sm:size-8 sm:text-base">
              {number}
            </span>
          )}
        </span>
        <div className="min-w-0 sm:self-end">
          <h1
            className={clsx(
              'flex flex-wrap items-center gap-x-2 text-2xl font-extrabold tracking-tight sm:text-3xl',
              action && 'pr-28 sm:pr-32',
            )}
          >
            {name} <CopyName name={name} /> {badge}
          </h1>
          {sub && <p className="truncate text-sm text-muted">{sub}</p>}
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted sm:col-span-1 sm:col-start-2 sm:self-start">
          <PositionPills text={positions} />
          {age != null && <span className="whitespace-nowrap">{age} years</span>}
          {nation && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Flag nation={nation} />
              {nation}
            </span>
          )}
          {club && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <ClubCrest id={club.id} />
              {club.name}
            </span>
          )}
          {extra}
        </div>
      </div>
    </section>
  )
}
