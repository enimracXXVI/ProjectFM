import { clsx } from 'clsx'
import { TEXT, useUrlState } from '../../lib/urlState'
import { ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import { bestSpot } from '../../lib/profile'
import { RolePicker } from './highlight'
import { popoverBox, Pitch, BestRoles, PositionsPitch } from './ProfilePitch'
import { Feet, Details } from './ProfileDetails'
import { AttributesWide, AttributesCompact } from './ProfileAttributes'
import { type ProfileData } from './shared'
import { FocusLine } from '../WhichFocus'
import { useHighlight } from './highlightState'
import { usePopover, useBestRole, useOverall } from './pitchHooks'

/** Who the training focus suggestion is for. */
const focusPlayer = (data: ProfileData) => ({
  name: data.name,
  attributes: data.attributes,
  positions: data.positions,
  extra: data.squad?.extra,
})

/** Mobile summary strip: small pitch, feet, a few facts and the best role. */
export function ProfileStrip({ data }: { data: ProfileData }) {
  const best = useBestRole(data)
  const overall = useOverall(data)
  const { open, setOpen, ref } = usePopover()
  return (
    <div
      ref={ref}
      className="relative mb-3 grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-3 card p-2 lg:hidden"
    >
      <button type="button" aria-label="Show best roles" onClick={() => setOpen((o) => !o)}>
        <Pitch positions={data.positions} ratings={data.ratings} small />
      </button>
      <div className="min-w-0">
        <Feet feet={data.feet} />
        <p className="mt-1 truncate text-xs text-muted">
          {data.summary.filter(Boolean).join(' · ')}
        </p>
        {best && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="mt-0.5 flex items-center text-xs text-lime-300"
          >
            Best: {best.role.name} {best.score}
            {overall !== null && <span className="ml-2 text-muted">· Overall {overall}</span>}
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        )}
        <FocusLine player={focusPlayer(data)} squad={data.squad} />
      </div>
      {open && (
        <div className={clsx(popoverBox, 'top-full right-0 left-0 mt-1')}>
          <BestRoles data={data} spot={bestSpot(data.positions, data.ratings)} />
        </div>
      )}
    </div>
  )
}

/** The Profile tab: desktop side card + attribute columns; mobile compact grid + details. */
export function ProfileTab({
  data,
  footer,
  extra,
}: {
  data: ProfileData
  footer?: ReactNode
  /** More boxes under the attributes (contract, plan, notes), beside the long side card. */
  extra?: ReactNode
}) {
  const [roleId, setRoleId] = useUrlState('highlight', '', TEXT)
  const highlight = useHighlight(roleId)
  return (
    <>
      <div className="hidden gap-4 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 self-start card p-4">
          <PositionsPitch data={data} />
          <div className="-mt-3 flex justify-center">
            <FocusLine player={focusPlayer(data)} squad={data.squad} />
          </div>
          <RolePicker data={data} value={roleId} onChange={setRoleId} />
          <Details data={data} withFeet />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="card p-4">
            <AttributesWide data={data} highlight={highlight} />
            {footer && <div className="mt-3 text-xs text-muted">{footer}</div>}
          </div>
          {extra}
        </div>
      </div>
      <div className="grid gap-3 lg:hidden">
        <div className="card p-3">
          <RolePicker data={data} value={roleId} onChange={setRoleId} />
        </div>
        <div className="card p-2">
          <AttributesCompact data={data} highlight={highlight} />
          {footer && <div className="mt-2 text-xs text-muted">{footer}</div>}
        </div>
        <div className="min-w-0 card p-4">
          <Details data={data} withFeet={false} />
        </div>
        {extra}
      </div>
    </>
  )
}

/** Tabs under the player header. */
export function ProfileTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: [T, string][]
  value: T
  onChange: (t: T) => void
}) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-border" role="tablist">
      {tabs.map(([t, label]) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={value === t}
          onClick={() => onChange(t)}
          className={clsx(
            'min-h-11 shrink-0 border-b-2 px-2 text-[13px] sm:px-3 sm:text-sm',
            value === t
              ? 'border-accent font-semibold text-text'
              : 'border-transparent text-muted hover:text-text',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
