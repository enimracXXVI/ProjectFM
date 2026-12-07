import { clsx } from 'clsx'
import { PlayerCard } from '../../components/PlayerCard'
import { Flag } from '../../components/Pictures'
import { PositionPills } from '../../components/PositionPills'
import { StatusChip } from '../../components/StatusChip'
import { TeamBadge } from '../../components/TeamBadge'
import { isLoanedIn } from '../../data/config'
import { loanNameStyle, loanRowStyle } from '../../lib/loanStyle'
import { PlanChips } from '../../components/Plans'

import type { SquadState } from './useSquad'

export function SquadCards({ s }: { s: SquadState }) {
  const { config, data, layout, setEditing, players } = s
  return (
    <ul
      className={clsx(
        'grid grid-cols-[minmax(0,1fr)] gap-2 md:hidden',
        layout === 'table' && 'hidden',
      )}
    >
      {players.map((p) => (
        <li key={p.id}>
          <PlayerCard
            to={`/squad/${p.id}`}
            faceId={p.fm_uid}
            number={p.squad_number}
            name={p.name}
            dim={!p.in_squad}
            style={isLoanedIn(p) ? loanRowStyle(config.loanColors) : undefined}
            nameStyle={isLoanedIn(p) ? loanNameStyle(config.loanColors) : undefined}
            nameTitle={isLoanedIn(p) ? `On loan from ${p.extra['Loan from']}` : undefined}
            badges={
              <>
                <TeamBadge player={p} />
                <StatusChip code={p.extra.status} />
                <PlanChips player={p} squad={data} onEdit={() => setEditing(p)} />
              </>
            }
            right={
              config.showHidden &&
              p.extra.CA != null && (
                <span className="text-muted tabular-nums">
                  {String(p.extra.CA)}/{String(p.extra.PA ?? '–')}
                </span>
              )
            }
            meta={
              <>
                <PositionPills text={p.positions} />
                <span className="inline-flex items-center gap-1">
                  <Flag nation={p.nation} />
                  {p.nation}
                </span>
                {p.age != null && <span>{p.age} yrs</span>}
              </>
            }
          />
        </li>
      ))}
    </ul>
  )
}
