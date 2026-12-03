import { Children, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Cards of different heights packed in equal-width columns.
 *
 * With `weights` (each card's height in lines), the tallest cards are placed first, each in the
 * column with the least so far, so the columns come out as even as possible; the last card of
 * every column then stretches, so all columns end on the same line. Without weights, the cards
 * go left to right in order.
 *
 * `lead` (e.g. a chart) takes the first column on its own, centred against the others.
 */
export function Masonry({
  children,
  weights,
  lead,
  minWidth = 340,
  max = 4,
}: {
  children: ReactNode
  weights?: number[]
  lead?: ReactNode
  /** Narrowest a column may be, in pixels. */
  minWidth?: number
  max?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [cols, setCols] = useState(1)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () =>
      setCols(Math.max(1, Math.min(max, Math.floor((el.clientWidth + 16) / (minWidth + 16)))))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [minWidth, max])
  const items = Children.toArray(children)
  const leadCol = lead && cols > 1 ? 1 : 0
  const n = Math.max(1, Math.min(cols - leadCol, items.length || 1))
  const columns = pack(items.length, n, weights).map((col) => col.map((i) => items[i]))
  return (
    <div
      ref={ref}
      className="grid items-stretch gap-4"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {lead && (
        <div className={leadCol ? 'flex min-w-0 flex-col justify-center' : 'col-span-full'}>
          {lead}
        </div>
      )}
      {columns.map((col, c) => (
        <div
          key={c}
          className={
            'flex min-w-0 flex-col gap-4' + (weights ? ' [&>*:last-child]:flex-1' : '')
          }
        >
          {col}
        </div>
      ))}
    </div>
  )
}

/** Which items (by index) go in each column. */
export function pack(count: number, cols: number, weights?: number[]): number[][] {
  const out: number[][] = Array.from({ length: cols }, () => [])
  if (!weights) {
    for (let i = 0; i < count; i++) out[i % cols].push(i)
    return out
  }
  const load = new Array(cols).fill(0)
  const order = [...Array(count).keys()].sort((a, b) => (weights[b] ?? 0) - (weights[a] ?? 0))
  for (const i of order) {
    const c = load.indexOf(Math.min(...load))
    out[c].push(i)
    load[c] += weights[i] ?? 0
  }
  // Inside a column, keep the original order
  return out.map((col) => col.sort((a, b) => a - b))
}
