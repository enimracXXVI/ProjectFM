import { clsx } from 'clsx'
import { KEY_LABEL, KEY_ROW, PREFERRED_LABEL, PREFERRED_ROW } from '../../lib/roleMarks'
import { useLayoutEffect, useRef } from 'react'
import { TipText } from '../../components/Tooltip'
import type { PlayerRow } from '../../data/db'
import { type Row } from './rows'

export type Series = { name: string; color: string; player: PlayerRow }

/** A short name with its full name on hover, focus or tap. */
export const Best = () => (
  <span className="ml-1 text-xs text-muted" aria-label="best">
    ▲
  </span>
)
const Equal = () => (
  <span className="ml-1 text-xs text-muted" aria-label="all the same">
    =
  </span>
)
/** Sticky first column: keeps its solid background, so only text and the side bar change. */
const MARK_LABEL = {
  key: KEY_LABEL,
  preferred: PREFERRED_LABEL,
}
const MARK = {
  key: `${KEY_ROW} text-text`,
  preferred: `${PREFERRED_ROW} text-text`,
}

/** Wide comparison: which blocks go in each column, and their order when stacked. */
const LEFT = ['Profile', 'Positions', 'Roles']
const RIGHT = ['Hidden']
const ORDER = ['Profile', 'Positions', 'Roles', 'Hidden']

/** Rows split at their group headings. */
function groupsOf(rows: Row[]) {
  const out: { label: string; rows: Extract<Row, { type: 'row' }>[] }[] = []
  for (const r of rows) {
    if (r.type === 'group') out.push({ label: r.label, rows: [] })
    else if (out.length) out[out.length - 1].rows.push(r)
    else out.push({ label: '', rows: [r] })
  }
  return out.filter((g) => g.rows.length)
}

/** Phones: names stay on top, every row shows all players side by side. Wider: a table. */
export function CompareRows({ rows, series }: { rows: Row[]; series: Series[] }) {
  const cols = { gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }
  const grid = {
    gridTemplateColumns: `minmax(6rem, 1fr) repeat(${series.length}, minmax(0, 1fr))`,
  }
  return (
    <>
      {/* Phone */}
      <div className="md:hidden">
        <div
          className="sticky -top-4 z-10 -mx-4 grid gap-1 border-b border-border bg-bg px-4 pt-3 pb-2"
          style={cols}
        >
          {series.map((s) => (
            <span
              key={s.player.id}
              className="flex min-w-0 items-center justify-center gap-1.5 text-xs font-semibold"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span className="truncate">{s.player.name.split(' ').at(-1)}</span>
            </span>
          ))}
        </div>
        {rows.map((r, i) =>
          r.type === 'group' ? (
            <h3
              key={i}
              className="mt-3 mb-0.5 text-xs font-semibold tracking-wide text-muted uppercase"
            >
              {r.label}
            </h3>
          ) : (
            <div
              key={i}
              className={clsx('border-b border-border/60 px-1 py-0.5', r.mark && MARK[r.mark])}
            >
              <div className="text-xs text-muted">
                <TipText title={r.title}>{r.label}</TipText>
              </div>
              <div className="grid gap-1 text-center text-sm tabular-nums" style={cols}>
                {r.cells.map((c, j) => (
                  <span key={j} className={clsx('truncate', c.className, c.best && 'font-bold')}>
                    {/* The marker hangs off the right so the value stays centred */}
                    <span className="relative inline-block">
                      <TipText title={c.title}>{c.node ?? c.text}</TipText>
                      {(c.best || c.equal) && (
                        <span className="absolute top-0 left-full">
                          {c.best ? <Best /> : <Equal />}
                        </span>
                      )}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ),
        )}
      </div>

      {/* Tablet and desktop: one block per group (Profile, Positions, Roles, Hidden), styled like
          the attribute card, flowing into as many columns as fit */}
      <div className="@container hidden h-full card p-3 md:block">
        {/* One column: Profile, Positions, Roles, Hidden. Two: Profile, Positions and Roles on the
            left, Hidden on its own on the right. */}
        <div className="flex flex-col gap-3 @2xl:grid @2xl:grid-cols-2 @2xl:items-start @2xl:gap-x-4">
          {[LEFT, RIGHT].map((side, n) => (
            <div key={n} className="contents @2xl:flex @2xl:flex-col @2xl:gap-3">
              {groupsOf(rows)
                .filter(
                  (g) =>
                    side.includes(g.label) ||
                    (n === 0 && !LEFT.includes(g.label) && !RIGHT.includes(g.label)),
                )
                .map((g) => (
                  <section
                    key={g.label}
                    style={{ order: ORDER.indexOf(g.label) }}
                    className="grid content-start text-sm"
                  >
                    <div
                      className="grid items-end gap-x-2 border-b border-border pb-1 text-xs"
                      style={grid}
                    >
                      <span className="font-semibold tracking-wide text-muted uppercase">
                        {g.label}
                      </span>
                      {series.map((s) => (
                        <span key={s.player.id} className="flex justify-end" title={s.name}>
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: s.color }}
                          />
                        </span>
                      ))}
                    </div>
                    {g.rows.map((r, i) => (
                      <div
                        key={i}
                        className={clsx(
                          'grid items-center gap-x-2 border-b border-border/30 py-0.5 pl-1.5',
                          r.mark === 'key' && KEY_ROW,
                          r.mark === 'preferred' && PREFERRED_ROW,
                        )}
                        style={grid}
                      >
                        <span
                          className={clsx('leading-tight text-muted', r.mark && MARK_LABEL[r.mark])}
                        >
                          <TipText title={r.title}>{r.label}</TipText>
                        </span>
                        {r.cells.map((c, j) => (
                          <span
                            key={j}
                            className={clsx(
                              'flex min-w-0 items-center justify-end text-right leading-tight tabular-nums',
                              c.className,
                              c.best && 'font-semibold',
                            )}
                          >
                            <span data-fit-cell className="min-w-0">
                              <TipText title={c.title}>
                                {c.fit && !c.node ? <FitText text={c.text} /> : (c.node ?? c.text)}
                              </TipText>
                            </span>
                            {/* Same fixed slot as the attribute card, so every value lines up */}
                            {series.length > 1 && (
                              <span
                                className="inline-block w-2.5 shrink-0 text-center text-[10px] font-normal text-muted"
                                aria-label={c.best ? 'best' : c.equal ? 'all the same' : undefined}
                              >
                                {c.best ? '▲' : c.equal ? '=' : ''}
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    ))}
                  </section>
                ))}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

/**
 * Text that wraps only between words; when one word is still wider than its cell, the font
 * shrinks (down to 70%) until it fits, instead of breaking the word or cutting it with "…".
 */
function FitText({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const span = ref.current
    const cell = span?.closest('[data-fit-cell]') as HTMLElement | null
    if (!span || !cell) return
    const fit = () => {
      let s = 1
      span.style.fontSize = '1em'
      while (s > 0.7 && span.scrollWidth > cell.clientWidth + 0.5) {
        s -= 0.05
        span.style.fontSize = `${s}em`
      }
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(cell)
    return () => ro.disconnect()
  }, [text])
  return (
    <span ref={ref} className="inline-block max-w-full [overflow-wrap:normal] break-keep">
      {text}
    </span>
  )
}
