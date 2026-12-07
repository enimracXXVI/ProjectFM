import { clsx } from 'clsx'
import { guideFor } from '../../data/traitGuide'
import { traitNames } from '../../data/traits'
import { useConfig } from '../../lib/config'
import { footColor, footLevel, footTextColor } from '../../lib/profile'
import { Tooltip } from '../Tooltip'

import { popoverBox } from './ProfilePitch'
import { type ProfileData, heading } from './shared'
import { usePopover } from './pitchHooks'

/** One foot: letter and a meter, one step per foot word (FM's "Weak" to "Very Strong"). */
export function Foot({ side, value }: { side: 'L' | 'R'; value: string | number | null }) {
  const { footWords, footMins } = useConfig()
  const f = footLevel(value, footWords, footMins)
  const label = `${side === 'L' ? 'Left' : 'Right'} foot: ${f ? (f.value !== null ? `${f.word} (${f.value})` : f.word) : 'unknown'}`
  return (
    <Tooltip title={label}>
      <span
        tabIndex={0}
        aria-label={label}
        className="flex w-full cursor-help items-center gap-1.5"
      >
        <span
          className={clsx(
            'w-3 text-sm font-extrabold',
            f ? footTextColor(f.level, f.of) : 'text-muted',
          )}
        >
          {side}
        </span>
        <span className="flex flex-1 gap-0.5">
          {Array.from({ length: f?.of ?? 6 }, (_, i) => (
            <span
              key={i}
              className={clsx(
                'h-2 flex-1 rounded-sm',
                f && i < f.level ? footColor(f.level, f.of) : 'bg-surface-2',
              )}
            />
          ))}
        </span>
      </span>
    </Tooltip>
  )
}

export function Feet({ feet }: { feet: ProfileData['feet'] }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <Foot side="L" value={feet[0]} />
      <Foot side="R" value={feet[1]} />
    </div>
  )
}

/** Trait names; the (i) opens what the trait does and what it suits. */
function Traits({ traits }: { traits: string }) {
  const config = useConfig()
  const names = traitNames(traits, config.traitNames)
  if (!names.length) return <p className="text-sm text-muted">No traits.</p>
  return (
    <ul className="text-sm">
      {names.map((t) => (
        <TraitRow key={t} name={t} />
      ))}
    </ul>
  )
}

function TraitRow({ name }: { name: string }) {
  const config = useConfig()
  const g = guideFor(name, config.traitGuide)
  const { open, setOpen, ref } = usePopover()
  return (
    <li ref={ref as never} className="relative border-b border-border/40 last:border-0">
      {g && (g.about || g.suits.length > 0) ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-8 w-full cursor-help items-center text-left hover:text-accent"
        >
          {name}
        </button>
      ) : (
        <div className="flex min-h-8 items-center">{name}</div>
      )}
      {open && g && (
        <div className={clsx(popoverBox, 'top-full right-0 left-0 z-30 lg:right-auto lg:w-80')}>
          <p className="font-semibold">{name}</p>
          {g.about && <p className="mt-1">{g.about}</p>}
          {g.suits.length > 0 && (
            <p className="mt-1 text-xs text-muted">Suits {g.suits.join(', ')}</p>
          )}
        </div>
      )}
    </li>
  )
}

function InfoRows({ info }: { info: ProfileData['info'] }) {
  return (
    <dl className="grid text-sm">
      {info.map((r) => (
        <div key={r.label} className="flex min-h-7 min-w-0 items-center justify-between gap-3">
          <dt className="shrink-0 text-muted">{r.label}</dt>
          <dd
            className="flex min-w-0 items-center justify-end gap-1.5 text-right"
            title={typeof r.value === 'string' ? r.value : undefined}
          >
            {typeof r.value === 'string' || typeof r.value === 'number' ? (
              <span className="truncate">{r.value}</span>
            ) : (
              (r.value ?? '–')
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Info, traits and the extra sections (desktop left card, mobile bottom card). */
export function Details({ data, withFeet }: { data: ProfileData; withFeet: boolean }) {
  return (
    <div className="grid gap-4">
      {withFeet && (
        <section>
          <h2 className={heading}>Feet</h2>
          <Feet feet={data.feet} />
        </section>
      )}
      <section>
        <h2 className={heading}>Info</h2>
        <InfoRows info={data.info} />
      </section>
      {data.traits !== null && (
        <section>
          <h2 className={heading}>Traits</h2>
          <Traits traits={data.traits} />
        </section>
      )}
      {data.sections.map((s) => (
        <section key={s.title}>
          <h2 className={heading}>{s.title}</h2>
          {s.body}
        </section>
      ))}
    </div>
  )
}
