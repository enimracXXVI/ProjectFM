const UNITS: [number, string][] = [
  [1_000_000_000, 'B'],
  [1_000_000, 'M'],
  [1_000, 'K'],
]

function compact(value: number): string {
  const abs = Math.abs(value)
  for (const [size, suffix] of UNITS) {
    if (abs >= size) {
      // One decimal, trailing ".0" dropped: 12.5M, 4K
      const n = Math.round((value / size) * 10) / 10
      return `${n}${suffix}`
    }
  }
  return String(Math.round(value))
}

/**
 * Formats money compactly in FM style, e.g. 12_500_000 -> "€12.5M".
 * Hand-rolled instead of Intl compact notation, whose output differs between browsers.
 */
export function formatMoney(value: number, symbol = '€'): string {
  const sign = value < 0 ? '-' : ''
  return `${sign}${symbol}${compact(Math.abs(value))}`
}

/** Formats a weekly wage, e.g. 45_000 -> "€45K p/w". */
export function formatWage(value: number, symbol = '€'): string {
  return `${formatMoney(value, symbol)} p/w`
}

const two = (n: number) => String(n).padStart(2, '0')

/**
 * The app's one date format, dd/mm/yyyy: from an ISO date ("2028-03-18", read as written, no
 * time zone shift), an ISO timestamp or a Date (local day). Null when missing or unreadable.
 */
export function formatDate(d: string | Date | null | undefined): string | null {
  if (!d) return null
  if (typeof d === 'string') {
    const m = d.match(/^(\d{4})-(\d{2})-(\d{2})(?![T\d])/)
    if (m) return `${m[3]}/${m[2]}/${m[1]}`
    d = new Date(d)
  }
  if (Number.isNaN(d.getTime())) return null
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** "2003-01-14" (ISO date) as dd/mm/yyyy; null when missing. */
export const isoDate = (iso: string | null | undefined) => formatDate(iso)

/** Dates stored as text by older imports ("18/3/2028") written dd/mm/yyyy ("18/03/2028"). */
export const padDates = (text: string) =>
  text.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (_, d, m, y) => `${two(+d)}/${two(+m)}/${y}`)
