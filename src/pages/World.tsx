import { useWorldResults, useWorldUrlState } from './world/hooks'
import { seasonText } from '../data/seasons'
import { PlayerPreview } from '../components/world/PlayerPreview'
import { PageHeader, ImportButton, Placeholder } from '../components/ui'
import { useCurrentCareer } from '../lib/career'
import { usePlayers } from '../data/hooks'
import { useConfig } from '../lib/config'
import { useWorld } from '../world/hooks'
import { PAGE } from './world/shared'

import { worldView } from './world/view'
import { WorldControls } from './world/Controls'
import { WorldCards } from './world/Cards'
import { WorldTable } from './world/Table'
export function World() {
  const career = useCurrentCareer()
  const { data: squadPlayers } = usePlayers(career.id)
  const mySquad = (squadPlayers ?? [])
    .filter((p) => p.in_squad && p.fm_uid != null)
    .sort((a, b) => a.name.localeCompare(b.name))
  const config = useConfig()
  const { data, isPending, error } = useWorld(career.id)

  const urlState = useWorldUrlState()
  const { setProfileId, setBetter, setSorts, limit, setLimit, preview, setPreview } = urlState
  const worldResults = useWorldResults(urlState, { career, config, data })
  const { filters, statsSeason, stats, reg, results } = worldResults

  if (isPending)
    return (
      <>
        <PageHeader title="World" />
        <Placeholder>Opening the world database…</Placeholder>
      </>
    )
  if (error) return <Placeholder>{error.message}</Placeholder>
  if (!data)
    return (
      <>
        <PageHeader title="World" />
        <Placeholder action={<ImportButton />}>
          No world database yet. Import your FM save to fill it with every player in the game.
        </Placeholder>
      </>
    )

  const view = worldView(urlState, worldResults, { career, config, data, mySquad })
  const { leagueText } = view

  return (
    <>
      <PageHeader
        title="World"
        count={
          results.length === data.file.rows.length
            ? results.length.toLocaleString()
            : `${results.length.toLocaleString()} of ${data.file.rows.length.toLocaleString()}`
        }
        info="Attributes are FM's exact values; money in € at FM's rate."
      />

      <WorldControls s={urlState} r={worldResults} v={view} />

      <WorldCards s={urlState} r={worldResults} v={view} />

      {/* Tablet / desktop */}
      <WorldTable s={urlState} r={worldResults} v={view} />

      {results.length > limit && (
        <button
          type="button"
          onClick={() => setLimit(limit + PAGE)}
          className="mt-3 min-h-11 w-full rounded-lg border border-border text-sm font-semibold hover:bg-surface-2"
        >
          Show more ({(results.length - limit).toLocaleString()} left)
        </button>
      )}
      {preview !== null &&
        (() => {
          const row = data.file.rows.find((r) => r[0] === preview)
          return row ? (
            <PlayerPreview
              row={row}
              file={data.file}
              stats={stats}
              reg={reg}
              seasonLabel={statsSeason !== null ? seasonText(statsSeason) : null}
              profileId={filters.profileId || null}
              leagueText={leagueText(row)}
              onClose={() => setPreview(null)}
              onFindBetter={(id) => {
                setProfileId(id)
                setBetter(row[0])
                setSorts([])
                setPreview(null)
              }}
            />
          ) : null
        })()}
    </>
  )
}
