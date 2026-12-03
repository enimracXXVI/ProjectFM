import { clsx } from 'clsx'
import { TipText } from './Tooltip'
import { useState } from 'react'
import { ATTRIBUTE_INFO } from '../data/attributeInfo'
import { attributeLabel } from '../data/config'
import type { PlayerRow } from '../data/db'
import { roleShort, type RoleDef } from '../data/roles'
import { attrColor, attrNumber, formatAttr } from '../lib/attributes'
import { useConfig } from '../lib/config'
import { KEY_ROW, PREFERRED_ROW } from '../lib/roleMarks'

export interface GridPlayer {
  key: string
  colour: string
  p: PlayerRow
}

/**
 * Players' attributes side by side, laid out like FM's attribute screen (the sections of
 * Settings > Layout in their columns), one value per player: the best marked ▲, all the same
 * =. The role's key and preferred attributes are marked. With one player it is his screen.
 */
export function AttributeGrid({
  players,
  goalkeepers,
  role,
}: {
  players: GridPlayer[]
  goalkeepers: boolean
  role: RoleDef | null | undefined
}) {
  const config = useConfig()
  const [roleOnly, setRoleOnly] = useState(false)
  const many = players.length > 1
  // Full names on one column, or wherever they fit beside the values (two players need less room)
  const fullAt =
    players.length <= 2 ? 'hidden @max-lg:inline @2xl:inline' : 'hidden @max-lg:inline @4xl:inline'
  const shortAt = players.length <= 2 ? '@max-lg:hidden @2xl:hidden' : '@max-lg:hidden @4xl:hidden'
  const key = new Set(role?.key ?? [])
  const pref = new Set(role?.preferred ?? [])
  const columns = config.layout[goalkeepers ? 'goalkeepers' : 'outfield']
    .map((col) =>
      col
        .filter((x) => x.label !== 'Hidden')
        .map((x) => ({
          ...x,
          attributes: x.attributes.filter(
            (a) =>
              (!roleOnly || key.has(a) || pref.has(a)) &&
              players.some((c) => c.p.attributes[a] !== undefined),
          ),
        }))
        .filter((x) => x.attributes.length),
    )
    .filter((col) => col.length)
  // Narrower values with four or more players, so the card still fits beside the other blocks
  const valueWidth = players.length >= 5 ? '1.75rem' : players.length === 4 ? '2rem' : '2.6rem'
  const grid = { gridTemplateColumns: `minmax(0,1fr) repeat(${players.length}, ${valueWidth})` }
  const abbr = (a: string) =>
    config.attributes[a]?.abbr || ATTRIBUTE_INFO[a]?.abbr || attributeLabel(config, a).slice(0, 3)
  const cell = (a: string) => {
    const vals = players.map((c) => attrNumber(c.p.attributes[a]))
    const known = vals.filter((v): v is number => v !== null)
    const top = known.length ? Math.max(...known) : null
    const same = many && known.length === players.length && known.every((v) => v === known[0])
    const unique = many && !same && top !== null && known.filter((v) => v === top).length === 1
    return players.map((c, k) => ({
      text: formatAttr(c.p.attributes[a]),
      colour: attrColor(c.p.attributes[a]),
      best: unique && vals[k] === top,
      same,
    }))
  }
  return (
    <div className="@container grid gap-3">
      {role && (
        <label className="flex min-h-9 items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={roleOnly}
            onChange={(e) => setRoleOnly(e.target.checked)}
          />
          Only {roleShort(role)} key and preferred attributes
        </label>
      )}
      <div className="grid gap-x-4 gap-y-3 @lg:grid-cols-2 @2xl:grid-cols-3">
        {columns.map((col, ci) => (
          <div key={ci} className="grid content-start gap-3">
            {col.map((sec) => (
              <div key={sec.label} className="grid content-start">
                <div
                  className="grid items-end gap-x-1 border-b border-border pb-1 text-xs"
                  style={grid}
                >
                  <span className="font-semibold tracking-wide text-muted uppercase">
                    {sec.label}
                  </span>
                  {many &&
                    players.map((c) => (
                      <span key={c.key} className="flex justify-end" title={c.p.name}>
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: c.colour }}
                        />
                      </span>
                    ))}
                </div>
                {sec.attributes.map((a) => (
                  <div
                    key={a}
                    className={clsx(
                      'grid items-center gap-x-1 border-b border-border/30 py-0.5 pl-1.5 text-sm',
                      key.has(a) ? KEY_ROW : pref.has(a) && PREFERRED_ROW,
                    )}
                    style={grid}
                  >
                    <span className="truncate" title={attributeLabel(config, a)}>
                      {/* Full names when they fit beside every player's value, short ones otherwise */}
                      <span className={clsx(many && fullAt)}>{attributeLabel(config, a)}</span>
                      {many && (
                        <span className={shortAt}>
                          <TipText title={attributeLabel(config, a)}>{abbr(a)}</TipText>
                        </span>
                      )}
                    </span>
                    {cell(a).map((v, k) => (
                      <span
                        key={k}
                        className={clsx(
                          'text-right whitespace-nowrap tabular-nums',
                          v.colour,
                          v.best && 'font-bold',
                        )}
                      >
                        {v.text}
                        {many && (
                          <span
                            className="inline-block w-2.5 text-center text-[10px] text-muted"
                            aria-label={v.best ? 'best' : v.same ? 'all the same' : undefined}
                          >
                            {v.best ? '▲' : v.same ? '=' : ''}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
