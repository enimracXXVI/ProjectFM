import { clsx } from 'clsx'
import { matchFormations } from '../competitions/formation'
import { pairSubs } from '../competitions/subs'
import { PlayerLink } from '../components/PlayerLink'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { HeadToHead } from '../components/HeadToHead'
import { MatchLogCard } from '../components/MatchLogCard'
import { MatchStatsCard } from '../components/MatchStatsCard'
import { NotesPanel } from '../components/NotesPanel'
import { Card, Placeholder } from '../components/ui'
import { useCompetitions } from '../competitions/hooks'
import type { ReportPlayer } from '../competitions/types'
import { compLabel, fixtureKey, resultFor } from '../competitions/view'
import { usePlayers } from '../data/hooks'
import { matchLinkKey } from '../data/notes'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { lastName, ratingColor } from '../competitions/matchView'
import { MatchHero, MatchPitch, MatchTimeline, PlayerOfMatch, TopRated } from './matchParts'

export function Match() {
  const { dbId = '', key = '' } = useParams()
  const [params] = useSearchParams()
  const career = useCurrentCareer()
  const config = useConfig()
  const season = params.get('season') ? Number(params.get('season')) : null
  const { data, isPending, error } = useCompetitions(career.id, season)
  const { data: squad } = usePlayers(career.id)
  const comp = data?.competitions.find((c) => String(c.databaseId) === dbId)
  const f = comp?.fixtures.find((x) => fixtureKey(x) === key)

  if (isPending) return <p className="text-sm text-muted">Loading…</p>
  if (error) return <Placeholder>{error.message}</Placeholder>
  if (!data || !comp || !f) return <Placeholder>Match not found.</Placeholder>

  const report = data.squads?.find(
    (s) => s.date === f.date && s.home === f.home && s.away === f.away,
  )
  const isMine = f.home === data.club || f.away === data.club
  const myPlayers = f.home === data.club ? report?.homePlayers : report?.awayPlayers
  const mySquad = myPlayers ? new Set(myPlayers.map((p) => p.id)) : null
  const missing =
    isMine && mySquad
      ? (squad ?? [])
          .filter((p) => p.in_squad && !p.extra.team && p.fm_uid !== null && !mySquad.has(p.fm_uid))
          .map((p) => {
            const injury = (data.injuries ?? [])
              .filter(
                (i) =>
                  i.uniqueId === p.fm_uid &&
                  i.date &&
                  i.date <= (f.date ?? '') &&
                  daysBetween(i.date, f.date!) <= 120,
              )
              .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0]
            return { p, injury }
          })
      : []
  const opponentId = f.home === data.club ? f.away : f.home
  const squadId = new Map((squad ?? []).map((p) => [p.fm_uid, p.id]))
  const homeName = f.homeShort ?? f.homeName ?? ''
  const awayName = f.awayShort ?? f.awayName ?? ''
  // Starting formations, from the positions the save records for the match
  const shapes = matchFormations(data, comp.id, f)
  const linkOf = (p: ReportPlayer) => {
    const id = squadId.get(p.id)
    return id ? `/squad/${id}` : p.id !== null ? `/world/${p.id}` : null
  }

  return (
    <>
      {/* Score, timeline and line-ups on the left; stats and best players beside them */}
      <div className="grid items-start gap-x-4 xl:grid-cols-2">
        <div className="min-w-0">
          <MatchHero
            f={f}
            comp={comp.databaseId}
            compName={compLabel(config, comp)}
            homeName={homeName}
            awayName={awayName}
            shapes={shapes}
            result={isMine ? resultFor(f, data.club) : null}
            backTo={`/competitions/${dbId}?season=${data.season ?? ''}`}
            home={report?.homePlayers}
            away={report?.awayPlayers}
          />
          {(f.events?.length ?? 0) > 0 && (
            <MatchTimeline
              f={f}
              homeName={homeName}
              awayName={awayName}
              home={report?.homePlayers}
              away={report?.awayPlayers}
            />
          )}
          {report?.homePlayers && report.awayPlayers && (
            <MatchPitch
              home={report.homePlayers}
              away={report.awayPlayers}
              homeName={homeName}
              awayName={awayName}
              linkOf={linkOf}
            />
          )}
        </div>
        <div className="min-w-0">
          {report?.homeTeam && report.awayTeam && (
            <div className="mb-4">
              <MatchStatsCard
                homeTeam={report.homeTeam}
                awayTeam={report.awayTeam}
                homeName={homeName}
                awayName={awayName}
              />
            </div>
          )}
          {report?.homePlayers && report.awayPlayers && (
            <>
              <PlayerOfMatch
                home={report.homePlayers}
                away={report.awayPlayers}
                teamName={(side) => (side === 0 ? homeName : awayName)}
                against={[f.ag, f.hg]}
                linkOf={linkOf}
              />
              <TopRated home={report.homePlayers} away={report.awayPlayers} linkOf={linkOf} />
            </>
          )}
        </div>
      </div>

      {report?.homePlayers && report.awayPlayers ? (
        <>
          <h2 className="mt-2 mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
            Player stats
          </h2>
          <div className="grid gap-4 xl:grid-cols-2">
            <Lineup title={homeName} players={report.homePlayers} squadId={squadId} />
            <Lineup title={awayName} players={report.awayPlayers} squadId={squadId} />
          </div>
        </>
      ) : (
        <Placeholder>
          FM kept no match report for this game, so there are no line-ups or player stats.
        </Placeholder>
      )}

      {missing.length > 0 && (
        <Card className="mt-4">
          <h2 className="mb-2 font-semibold">Not in the matchday squad</h2>
          <ul className="grid gap-0.5 text-sm">
            {missing.map(({ p, injury }) => (
              <li key={p.id} className="flex min-h-9 items-center gap-2">
                <Link to={`/squad/${p.id}`} className="min-w-0 flex-1 truncate hover:text-accent">
                  {p.name}
                </Link>
                <span className={injury ? 'text-red-400' : 'text-muted'}>
                  {injury
                    ? `Injured ${injury.date}${injury.severity ? ` (${injury.severity}${injury.cause ? `, ${injury.cause.replace(/_/g, ' ')}` : ''})` : ''}`
                    : 'Not selected'}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {isMine && opponentId !== null && (
        <div className="mt-4">
          <HeadToHead
            opponent={opponentId}
            name={(f.home === opponentId ? f.homeShort : f.awayShort) ?? 'them'}
          />
        </div>
      )}

      {isMine && (
        <div className="mt-4">
          <MatchLogCard
            matchKey={key}
            competitionDbId={comp.databaseId}
            season={data.season}
            opponentFormation={f.home === data.club ? shapes.away : shapes.home}
          />
        </div>
      )}

      <div className="mt-4">
        <NotesPanel
          scope={{ kind: 'match', id: matchLinkKey(comp.databaseId, key, data.season) }}
        />
      </div>
    </>
  )
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
}

const COLUMNS: [string, string, (p: ReportPlayer) => string][] = [
  ['G', 'Goals', (p) => (p.goals ? String(p.goals) : '')],
  ['A', 'Assists', (p) => (p.assists ? String(p.assists) : '')],
  ['Sh', 'Shots (on target)', (p) => (p.shots ? `${p.shots} (${p.onTarget})` : '')],
  ['xG', 'Expected goals', (p) => (p.xg ? p.xg.toFixed(2) : '')],
  ['Pas', 'Passes completed / attempted', (p) => (p.passes ? `${p.passesDone}/${p.passes}` : '')],
  ['Tck', 'Tackles won / attempted', (p) => (p.tackles ? `${p.tacklesWon}/${p.tackles}` : '')],
  [
    'Hdr',
    'Headers won / aerial challenges',
    (p) => (p.aerials ? `${p.headersWon}/${p.aerials}` : ''),
  ],
]

/** One side's matchday squad: starters, substitutes who came on, unused substitutes. */
function Lineup({
  title,
  players,
  squadId,
}: {
  title: string
  players: ReportPlayer[]
  squadId: Map<number | null, string>
}) {
  // The save pairs subs for your team only; other teams' are paired by minute where possible
  const all = pairSubs(players)
  const groups: [string, typeof all][] = [
    ['Starting XI', all.filter((p) => p.start)],
    ['Substitutes', all.filter((p) => !p.start && p.on).sort((a, b) => (a.on ?? 0) - (b.on ?? 0))],
    ['Unused substitutes', all.filter((p) => !p.start && !p.on)],
  ]
  return (
    <Card className="min-w-0">
      <h2 className="mb-2 font-semibold">{title}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 pr-2 text-left font-normal">Player</th>
              {COLUMNS.map(([short, long]) => (
                <th key={short} className="px-1.5 py-1 text-center font-normal" title={long}>
                  {short}
                </th>
              ))}
              <th className="py-1 pl-1.5 text-right font-normal" title="Match rating">
                Rat
              </th>
            </tr>
          </thead>
          {groups.map(([label, list]) =>
            list.length ? (
              <tbody key={label}>
                <tr>
                  <td
                    colSpan={COLUMNS.length + 2}
                    className="pt-3 pb-1 text-xs font-semibold tracking-wide text-muted uppercase"
                  >
                    {label}
                  </td>
                </tr>
                {list.map((p, i) => {
                  const id = squadId.get(p.id)
                  return (
                    <tr key={`${p.id}-${i}`} className="border-t border-border/50">
                      <td className="py-1.5 pr-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          {id ? (
                            <Link
                              to={`/squad/${id}`}
                              className="truncate whitespace-nowrap hover:text-accent"
                            >
                              {p.name ?? 'Unknown'}
                            </Link>
                          ) : (
                            <PlayerLink uid={p.id} className="truncate whitespace-nowrap">
                              {p.name ?? 'Unknown'}
                            </PlayerLink>
                          )}
                          {p.on && (
                            <span
                              className="shrink-0 text-xs whitespace-nowrap text-emerald-400"
                              title={
                                p.for
                                  ? `Came on for ${p.for}`
                                  : p.together
                                    ? `Came on with others at ${p.on}′ for one of ${p.together.join(', ')} (the save does not say which)`
                                    : 'Came on'
                              }
                            >
                              ↑{p.on}′
                              {p.for && <span className="text-muted"> for {lastName(p.for)}</span>}
                              {p.together && <span className="text-muted"> (?)</span>}
                            </span>
                          )}
                          {p.off && (
                            <span
                              className="shrink-0 text-xs whitespace-nowrap text-red-400"
                              title={
                                p.replacedBy
                                  ? `Replaced by ${p.replacedBy}`
                                  : p.together
                                    ? `Went off with others at ${p.off}′, replaced by one of ${p.together.join(', ')} (the save does not say which)`
                                    : 'Went off'
                              }
                            >
                              ↓{p.off}′
                              {p.replacedBy && (
                                <span className="text-muted"> {lastName(p.replacedBy)}</span>
                              )}
                              {p.together && !p.on && <span className="text-muted"> (?)</span>}
                            </span>
                          )}
                          {p.yellow > 0 && (
                            <span
                              className="h-3 w-2 shrink-0 rounded-[2px] bg-yellow-400"
                              title={p.yellow > 1 ? 'Two yellow cards' : 'Yellow card'}
                            />
                          )}
                          {p.red > 0 && (
                            <span
                              className="h-3 w-2 shrink-0 rounded-[2px] bg-red-500"
                              title="Red card"
                            />
                          )}
                        </span>
                      </td>
                      {COLUMNS.map(([short, , value]) => (
                        <td key={short} className="px-1.5 py-1.5 text-center whitespace-nowrap">
                          {value(p)}
                        </td>
                      ))}
                      <td
                        className={clsx(
                          'py-1.5 pl-1.5 text-right font-semibold',
                          ratingColor(p.rating),
                        )}
                      >
                        {p.rating?.toFixed(1) ?? ''}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            ) : null,
          )}
        </table>
      </div>
    </Card>
  )
}
