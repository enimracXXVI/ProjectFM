import { Link } from 'react-router-dom'
import { PageHeader, ImportButton, Placeholder } from '../components/ui'
import { PlanDialog } from '../components/Plans'
import { SQUAD_LINKS } from './squad/columns'
import { useSquad } from './squad/useSquad'
import { SquadControls } from './squad/Controls'
import { SquadCards } from './squad/Cards'
import { SquadTable } from './squad/Table'
import { LeftPlayers } from './squad/LeftPlayers'

export function Squad() {
  const s = useSquad()
  const { isPending, error, isPast, data, editing, setEditing, total } = s

  if (isPending) return <PageHeader title="Squad" />
  if (error) return <Placeholder>{error.message}</Placeholder>

  return (
    <>
      {editing && <PlanDialog player={editing} squad={data} onClose={() => setEditing(null)} />}
      <PageHeader
        title="Squad"
        count={s.showLeft ? s.leftPlayers.length : total}
        actions={
          <div className="hidden flex-wrap gap-2 md:flex">
            {SQUAD_LINKS.map(([to, label, Icon]) => (
              <Link
                key={to}
                to={to}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface-2"
              >
                <Icon className="size-4 text-accent" aria-hidden />
                {label}
              </Link>
            ))}
          </div>
        }
      />

      {total === 0 && !isPast ? (
        <Placeholder action={<ImportButton />}>
          No players yet. Import your FM save to bring in your squad, with attributes, positions,
          contracts and season stats.
        </Placeholder>
      ) : (
        <>
          <SquadControls s={s} />

          {s.showLeft ? (
            // Players who left: only them, where they play now
            <LeftPlayers players={s.leftPlayers} />
          ) : (
            <>
              {/* Phones: cards */}
              <SquadCards s={s} />

              {/* Tablet / desktop: table */}
              <SquadTable s={s} />
            </>
          )}
        </>
      )}
    </>
  )
}
