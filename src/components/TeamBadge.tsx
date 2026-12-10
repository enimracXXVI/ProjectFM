import type { PlayerRow } from '../data/db'
import { teamLabel, teamOf } from '../data/teams'
import { joiningDate } from '../lib/loanStyle'

/** The player's team as the save has it (First team, U20, U18, YC, On loan), as plain text. */
export function TeamName({ player }: { player: Pick<PlayerRow, 'extra'> }) {
  return <span className="text-sm whitespace-nowrap">{teamLabel(teamOf(player))}</span>
}

/** Small badge for U20 / U18 players and players joining the club (nothing for the first team). */
export function TeamBadge({ player }: { player: Pick<PlayerRow, 'extra'> }) {
  const t = teamOf(player)
  // Agreed move to the club, from the save (the colour is Settings > Colours)
  const joins = joiningDate(player)
  if (joins)
    return (
      <span
        className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-violet-300"
        title={`Joining from ${joins}`}
      >
        Joining
      </span>
    )
  if (t === 'first') return null
  return (
    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-sky-300">
      {teamLabel(t)}
    </span>
  )
}
