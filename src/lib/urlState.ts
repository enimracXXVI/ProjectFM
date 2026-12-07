import { useSearchParams } from 'react-router-dom'

/**
 * A page setting (tab, filter, sort…) kept in the address bar, so the back button, a reload
 * or a shared link return to the same view. The default value is left out of the address.
 * Changes replace the current history entry instead of adding one.
 */
export function useUrlState<T>(
  key: string,
  initial: T,
  codec: { parse: (s: string) => T; format: (v: T) => string } = JSON_CODEC as never,
): [T, (value: T | ((prev: T) => T)) => void] {
  const [params, setParams] = useSearchParams()
  const read = (raw: string | null) => {
    if (raw === null) return initial
    try {
      return fitShape(initial, codec.parse(raw))
    } catch {
      return initial
    }
  }
  const value = read(params.get(key))
  const set = (arg: T | ((prev: T) => T)) => {
    // The live address, so several settings changed together all stick
    const live = new URLSearchParams(window.location.search)
    const next =
      typeof arg === 'function' ? (arg as (prev: T) => T)(read(live.get(key))) : (arg as T)
    const text = codec.format(next)
    if (text === codec.format(initial)) live.delete(key)
    else live.set(key, text)
    setParams(live, { replace: true, preventScrollReset: true })
  }
  return [value, set]
}

/**
 * A value read from the address in the shape the page expects, so a link written or edited by
 * hand cannot break the page: one value where a list is expected becomes a list of one, a
 * number where text is expected becomes text, anything else of the wrong kind is the default.
 */
export function fitShape<T>(initial: T, value: unknown): T {
  if (Array.isArray(initial)) {
    if (Array.isArray(value)) return value as T
    return (typeof value === 'string' || typeof value === 'number' ? [value] : initial) as T
  }
  if (initial === null || initial === undefined) return value as T
  if (Array.isArray(value)) return initial
  if (typeof initial === 'string' && typeof value === 'number') return String(value) as T
  if (typeof initial !== typeof value) return initial
  if (typeof value === 'number' && Number.isNaN(value)) return initial
  return value as T
}

const JSON_CODEC = {
  // Links written by hand (?tactic=<id>) are plain text, not JSON
  parse: (s: string) => {
    try {
      return JSON.parse(s) as unknown
    } catch {
      if (!s) throw new Error('empty')
      return s
    }
  },
  format: (v: unknown) => JSON.stringify(v),
}

/** Plain text, e.g. a tab name or a search box. */
export const TEXT = { parse: (s: string) => s, format: (s: string) => s }

/**
 * One of a fixed set of choices (a tab, a view…), each listed as a key, so leaving one out is a
 * type error. A value the page does not know (an old or hand-edited link) reads as the default.
 */
export function oneOf<T extends string>(choices: Record<T, true>) {
  return {
    parse: (s: string): T => {
      if (!Object.hasOwn(choices, s)) throw new Error(`Unknown choice: ${s}`)
      return s as T
    },
    format: (v: T) => v,
  }
}

/** On / off. */
export const BOOL = { parse: (s: string) => s === '1', format: (b: boolean) => (b ? '1' : '0') }

/** A whole number. */
export const NUM = { parse: (s: string) => Number(s), format: (n: number) => String(n) }

/** Column and direction, e.g. "age-desc". */
export const SORT = {
  parse: (s: string) => {
    const i = s.lastIndexOf('-')
    return { col: s.slice(0, i), asc: s.slice(i + 1) !== 'desc' }
  },
  format: (v: { col: string; asc: boolean }) => `${v.col}-${v.asc ? 'asc' : 'desc'}`,
}

/** Several sort columns in order, e.g. "positions-asc,ca-desc"; anything else reads as none. */
export const SORT_LIST = {
  parse: (s: string) =>
    s.startsWith('{') || s.startsWith('[') ? [] : s.split(',').filter(Boolean).map(SORT.parse),
  format: (v: { col: string; asc: boolean }[]) => v.map(SORT.format).join(','),
}

/**
 * Text kept in the address for a search or filter box. The box (SearchInput) keeps what is
 * typed to itself, so the page does not redraw at every key; the address (and whatever
 * filters on it) follows on Enter, when the box loses focus, or when it is emptied.
 * Returns the value and the props for a SearchInput.
 */
export function useUrlText(
  key: string,
): [string, { value: string; onSearch: (value: string) => void }] {
  const [stored, setStored] = useUrlState(key, '', TEXT)
  return [stored, { value: stored, onSearch: (v) => setStored(v.trim()) }]
}
