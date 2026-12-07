import { clsx } from 'clsx'
import { ConesIcon } from '../ConesIcon'
import { focusesFor } from '../../training/focus'
import { type ReactNode } from 'react'
import { HIDDEN_NAMES } from '../../data/attributeInfo'
import { attributeLabel } from '../../data/config'
import { formatAttr } from '../../lib/attributes'
import { useConfig } from '../../lib/config'
import { Tooltip } from '../Tooltip'

import { valueOf, colorOf, diffOf } from './attributeValues'
import { type ProfileData, heading } from './shared'
import { type Highlight, highlightClass } from './highlightState'

export interface Section {
  label: string
  /** CA / PA rows shown first (in the section that holds the hidden values). */
  pinned: { label: string; value: number | string | null }[]
  attributes: string[]
}

/**
 * The attribute columns from Settings → Attributes → Layout. Hidden values (only when shown)
 * sit wherever the layout puts them, with CA and PA leading their section.
 */
function useColumns(data: ProfileData): { sections: Section[] }[] {
  const config = useConfig()
  const hidden = new Map((data.hidden ?? []).map((h) => [h.label, h.value]))
  const layout = config.layout[data.goalkeeper ? 'goalkeepers' : 'outfield']
  // CA and PA lead the first section holding hidden values
  const first = layout
    .flat()
    .find((s) => data.hidden !== null && s.attributes.some((n) => HIDDEN_NAMES.has(n)))
  const pins = (data.hidden ?? []).filter((h) => h.strong && h.value !== null)
  return layout
    .map((col) => ({
      sections: col
        .map((s) => ({
          label: s.label,
          attributes: s.attributes.filter(
            (n) => data.attributes[n] !== undefined || (hidden.get(n) ?? null) !== null,
          ),
          pinned: s === first ? pins : [],
        }))
        .filter((s) => s.attributes.length > 0 || s.pinned.length > 0),
    }))
    .filter((c) => c.sections.length > 0)
}

function Diff({ d }: { d: number }) {
  if (!d) return null
  return (
    <span className={clsx('text-[10px]', d > 0 ? 'text-emerald-400' : 'text-red-400')}>
      {d > 0 ? `+${d}` : d}
    </span>
  )
}

/** Desktop: full names, one column per layout column. */
export function AttributesWide({ data, highlight }: { data: ProfileData; highlight: Highlight }) {
  const config = useConfig()
  const columns = useColumns(data)
  const cols = columns.length
  return (
    <div
      className={clsx(
        'grid gap-x-4 gap-y-4',
        cols >= 4
          ? 'grid-cols-2 xl:grid-cols-4'
          : cols === 3
            ? 'grid-cols-2 xl:grid-cols-3'
            : 'grid-cols-2',
      )}
    >
      {columns.map((col, ci) => (
        <div key={ci} className="grid content-start gap-3">
          {col.sections.map((section) => (
            <section key={section.label}>
              <h2 className={heading}>{section.label}</h2>
              <ul className="text-sm">
                {section.pinned.map((h) => (
                  <li
                    key={h.label}
                    className="flex min-h-7 items-center justify-between gap-2 rounded px-2 font-semibold odd:bg-surface-2/40"
                  >
                    <span>{h.label}</span>
                    <span className="tabular-nums">{h.value}</span>
                  </li>
                ))}
                {section.attributes.map((n) => {
                  const trained = data.trained?.includes(n)
                  const v = valueOf(data, n)
                  return (
                    <li
                      key={n}
                      className={clsx(
                        'flex min-h-7 items-center justify-between gap-2 rounded px-2',
                        highlightClass(highlight, n) ??
                          (trained
                            ? 'bg-accent/15 shadow-[inset_3px_0_0_var(--color-accent)]'
                            : 'odd:bg-surface-2/40'),
                      )}
                    >
                      <Tooltip
                        title={attributeLabel(config, n)}
                        content={
                          <>
                            <span className="block">
                              {config.attributes[n]?.description || attributeLabel(config, n)}
                            </span>
                            <TrainedBy attribute={n} />
                          </>
                        }
                      >
                        <span tabIndex={0} className="flex min-w-0 cursor-help items-center gap-1">
                          <span className="truncate">{attributeLabel(config, n)}</span>
                          {trained && (
                            <ConesIcon
                              className="size-3 shrink-0 text-accent"
                              aria-label={`Trained by ${data.trainedBy}`}
                            />
                          )}
                        </span>
                      </Tooltip>
                      <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                        <Diff d={diffOf(data, n)} />
                        <span className={clsx('w-6 text-right font-semibold', colorOf(n, v))}>
                          {formatAttr(v)}
                        </span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Mobile: the same columns with FM's three-letter names, so all fit on one screen. */
export function AttributesCompact({
  data,
  highlight,
}: {
  data: ProfileData
  highlight: Highlight
}) {
  const config = useConfig()
  const columns = useColumns(data)
  const abbr = (n: string) => config.attributes[n]?.abbr || n.slice(0, 3)
  const label = (t: string) => (
    <h2 className="mt-1 mb-1 truncate text-[9.5px] font-semibold tracking-wide text-muted uppercase first:mt-0">
      {t}
    </h2>
  )
  const cell = (
    key: string,
    name: string,
    short: string,
    value: ReactNode,
    cls: string,
    extra?: ReactNode,
    trained?: boolean,
  ) => (
    <Tooltip key={key} title={name}>
      <span
        tabIndex={0}
        className={clsx(
          'mb-0.5 flex w-full items-center justify-between gap-0.5 rounded px-1 py-0.5 text-xs',
          highlightClass(highlight, key) ??
            (trained
              ? 'bg-accent/15 shadow-[inset_2px_0_0_var(--color-accent)]'
              : 'bg-surface-2/40'),
        )}
      >
        <span className="min-w-0 truncate">
          {short}
          {extra}
        </span>
        <span className={clsx('font-semibold tabular-nums', cls)}>{value}</span>
      </span>
    </Tooltip>
  )
  return (
    <div
      className="grid items-start gap-1.5"
      style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
    >
      {columns.map((col, ci) => (
        <div key={ci} className="grid min-w-0">
          {col.sections.map((s) => (
            <div key={s.label} className="grid">
              {label(s.label)}
              {s.pinned.map((h) => cell(h.label, h.label, h.label, h.value, 'text-text'))}
              {s.attributes.map((n) => {
                const d = diffOf(data, n)
                const v = valueOf(data, n)
                return cell(
                  n,
                  attributeLabel(config, n),
                  abbr(n),
                  formatAttr(v),
                  colorOf(n, v),
                  d ? (
                    <span
                      className={clsx(
                        'ml-0.5 text-[9px]',
                        d > 0 ? 'text-emerald-400' : 'text-red-400',
                      )}
                    >
                      {d > 0 ? `+${d}` : d}
                    </span>
                  ) : undefined,
                  data.trained?.includes(n),
                )
              })}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/** The individual training focuses that work on an attribute (Settings > Training focuses). */
function TrainedBy({ attribute }: { attribute: string }) {
  const config = useConfig()
  const list = focusesFor(attribute, config.trainingFocuses)
  return (
    <span className="mt-1 block border-t border-border pt-1 text-muted">
      {list.length
        ? `Trained by: ${list.map((f) => f.name).join(', ')}`
        : 'No training focus works on it'}
    </span>
  )
}
