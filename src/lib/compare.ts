const KEY = 'projectfm.compare'

/** The last comparison, so "Compare" on a player page adds to it. */
function loadCompareIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

export function saveCompareIds(ids: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids))
  } catch {
    // Storage unavailable: the comparison still works from the URL
  }
}

/**
 * A new comparison with this player; the one before is passed along (`prev`) so the compare page
 * can name those players and add them back.
 */
export function compareUrlWith(id: string): string {
  const prev = loadCompareIds().filter((x) => x !== id)
  saveCompareIds([id])
  return `/compare?ids=${id}${prev.length ? `&prev=${prev.join(',')}` : ''}`
}
