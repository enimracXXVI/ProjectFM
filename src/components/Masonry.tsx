import { Children, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Cards of different heights packed in columns, read left to right: the first card goes in the
 * first column, the second in the second, and so on (CSS columns would fill top to bottom).
 * The number of columns follows the width available.
 */
export function Masonry({
  children,
  minWidth = 340,
  max = 4,
}: {
  children: ReactNode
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
  const items = Children.toArray(children).filter(Boolean)
  const columns = Array.from({ length: cols }, (_, c) => items.filter((_, i) => i % cols === c))
  return (
    <div
      ref={ref}
      className="grid items-start gap-4"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {columns.map((col, c) => (
        <div key={c} className="grid min-w-0 gap-4">
          {col}
        </div>
      ))}
    </div>
  )
}
