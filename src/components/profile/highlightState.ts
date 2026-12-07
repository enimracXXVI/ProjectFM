import { KEY_ROW, PREFERRED_ROW } from '../../lib/roleMarks'
import { useMemo } from 'react'
import { useConfig } from '../../lib/config'

/** A role picked to highlight its key and preferred attributes. */
export type Highlight = { key: Set<string>; preferred: Set<string> } | null

/** Highlight style of an attribute row: key, preferred, or dimmed when a role is picked. */
export function highlightClass(h: Highlight, n: string) {
  if (!h) return null
  if (h.key.has(n)) return KEY_ROW
  if (h.preferred.has(n)) return PREFERRED_ROW
  return 'opacity-45'
}

export function useHighlight(id: string): Highlight {
  const { roles } = useConfig()
  return useMemo(() => {
    const r = roles.find((x) => x.id === id)
    return r ? { key: new Set(r.key), preferred: new Set(r.preferred) } : null
  }, [roles, id])
}
