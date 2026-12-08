import { clsx } from 'clsx'
import { attributeLabel } from '../data/config'
import { attrColor } from '../lib/attributes'
import { useConfig } from '../lib/config'
import { KEY_TEXT, PREFERRED_TEXT } from '../lib/roleMarks'
import type { FocusForRole } from '../training/focus'
import type { SuggestionRole } from '../training/suggest'

/** The roles a suggestion is for: "Target Forward + Centre Forward (best fit)". */
export function SuggestionRoles({ roles }: { roles: SuggestionRole[] }) {
  return (
    <span>
      {roles.map((r, i) => (
        <span key={r.role.id}>
          {i > 0 && ' + '}
          {r.role.name}
          {!r.trained && <span className="text-muted"> (best fit)</span>}
        </span>
      ))}
    </span>
  )
}

/** Focuses that help his roles, best first; buttons when `onPick` is given. */
export function FocusSuggestionList({
  rows,
  current,
  onPick,
  disabled,
}: {
  rows: FocusForRole[]
  current?: string
  onPick?: (code: string) => void
  disabled?: boolean
}) {
  const config = useConfig()
  const attrs = (list: { attribute: string; value: number | null }[]) =>
    list.map(({ attribute, value }) => (
      <span key={attribute} className="whitespace-nowrap">
        <span className="text-muted">{attributeLabel(config, attribute)}</span>{' '}
        <span className={clsx('font-semibold tabular-nums', attrColor(value ?? undefined))}>
          {value ?? '–'}
        </span>
      </span>
    ))
  const Item = onPick ? 'button' : 'div'
  return (
    <ul className="grid gap-1">
      {rows.map((r, k) => (
        <li key={r.focus.code}>
          <Item
            {...(onPick
              ? { type: 'button' as const, disabled, onClick: () => onPick(String(r.focus.code)) }
              : {})}
            className={clsx(
              'grid w-full gap-0.5 rounded-lg px-3 py-2 text-left text-sm',
              onPick && 'hover:bg-surface-2',
              current === String(r.focus.code) && 'bg-accent/15 ring-1 ring-accent/50',
            )}
          >
            <span className="flex items-center gap-2 font-semibold">
              {r.focus.name}
              {k === 0 && (
                <span className="rounded bg-accent/20 px-1.5 py-0.5 text-[10px] tracking-wide text-accent uppercase">
                  Suggested
                </span>
              )}
            </span>
            {r.key.length > 0 && (
              <span className="flex flex-wrap gap-x-2 text-xs">
                <span className={KEY_TEXT}>Key</span>
                {attrs(r.key)}
              </span>
            )}
            {r.preferred.length > 0 && (
              <span className="flex flex-wrap gap-x-2 text-xs">
                <span className={PREFERRED_TEXT}>Preferred</span>
                {attrs(r.preferred)}
              </span>
            )}
          </Item>
        </li>
      ))}
    </ul>
  )
}
