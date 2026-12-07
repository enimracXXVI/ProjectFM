import { FM_GRID } from '../../tactics/fm'

/**
 * Text size for a last name on a pitch card: long names get smaller on phones, so the whole
 * name fits on one line in most cases (cut with … only when it still does not).
 */
export const nameSize = (name: string) =>
  name.length > 11
    ? 'text-[8.5px] sm:text-[11px]'
    : name.length > 8
      ? 'text-[9.5px] sm:text-[11px]'
      : 'text-[10.5px] sm:text-[11px]'

/** The grid cell (CSS row and column, attack at the top) of an FM position on the pitch. */
export function gridCell(id: string | undefined) {
  const g = id ? FM_GRID[id] : undefined
  return g ? { row: 6 - g.row, col: g.col + 1 } : null
}

/** The nearest grid cell to a place on the pitch (0–1 across, 0–1 up). */
export function cellFromPlace(p: { x: number; y: number } | undefined) {
  if (!p) return { row: 3, col: 3 }
  const row = Math.min(5, Math.max(0, Math.round((p.y - 0.07) / 0.16)))
  const col = Math.min(4, Math.max(0, Math.round((p.x - 0.1) / 0.2)))
  return { row: 6 - row, col: col + 1 }
}
