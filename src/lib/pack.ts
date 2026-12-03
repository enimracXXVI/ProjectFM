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
