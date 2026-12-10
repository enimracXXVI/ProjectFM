import type { CSSProperties } from 'react'
import { isJoining, isLoanedIn, type AppConfig, type LoanColors } from '../data/config'

/**
 * Inline styles for a player on loan at the club, by Settings > Colours: a tinted row (opaque,
 * so frozen table cells match) and/or a coloured name.
 */
export const loanRowStyle = (c: LoanColors): CSSProperties | undefined =>
  c.mode === 'row'
    ? { backgroundColor: `color-mix(in srgb, ${c.color} 16%, var(--color-surface))` }
    : undefined

export const loanNameStyle = (c: LoanColors): CSSProperties | undefined =>
  c.mode === 'off' ? undefined : { color: c.color }

/** yyyy-mm-dd as d/m/yyyy. */
const dmy = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d}/${m}/${y}`
}

/**
 * How Squad marks a player: joining the club (agreed move) or on loan at the club, by
 * Settings > Colours. Empty for everyone else.
 */
export function playerMark(
  p: { extra: Record<string, string> },
  config: Pick<AppConfig, 'loanColors' | 'joiningColors'>,
): { row?: CSSProperties; name?: CSSProperties; title?: string } {
  if (isJoining(p))
    return {
      row: loanRowStyle(config.joiningColors),
      name: loanNameStyle(config.joiningColors),
      title: `Joining from ${dmy(p.extra.Joining)}`,
    }
  if (isLoanedIn(p))
    return {
      row: loanRowStyle(config.loanColors),
      name: loanNameStyle(config.loanColors),
      title: `On loan from ${p.extra['Loan from']}`,
    }
  return {}
}

export const joiningDate = (p: { extra: Record<string, string> }) =>
  isJoining(p) ? dmy(p.extra.Joining) : null
