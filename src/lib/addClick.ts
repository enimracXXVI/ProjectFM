import { useRef } from 'react'

/** Two taps on the same thing within this many milliseconds count as a double tap. */
const DOUBLE_TAP_MS = 400

/**
 * Click picks one thing; Shift+click, or a double tap (phones), adds to what is picked.
 * A double tap first undoes its first tap, so the earlier picks are kept.
 */
export function useAddClick() {
  const last = useRef<{ key: string; at: number; before: unknown } | null>(null)
  return function pick<T>(
    key: string,
    shift: boolean,
    current: T,
    only: (base: T) => T,
    add: (base: T) => T,
  ): T {
    const now = Date.now()
    const prev = last.current
    const double = !shift && prev?.key === key && now - prev.at < DOUBLE_TAP_MS
    const base = double ? (prev.before as T) : current
    last.current = double ? null : { key, at: now, before: current }
    return shift || double ? add(base) : only(base)
  }
}
