import { ChevronRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Emblem } from '../components/Emblem'
import { MatchAnalysis } from '../components/analysis/MatchAnalysis'
import { PageHeader, Placeholder } from '../components/ui'
import { useCompetitions } from '../competitions/hooks'
import { ordinal } from '../competitions/season'
import { leagueTable } from '../competitions/league'
import { compInfo, compLabel, myFixtures, resultFor, scoreText } from '../competitions/view'
import { seasonLabel } from '../competitions/view'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { ResultBadge } from './competitionParts'

export function Competitions() {
  const career = useCurrentCareer()
  const config = useConfig()
  const [params, setParams] = useSearchParams()
  const wanted = params.get('season') ? Number(params.get('season')) : null
  const { data, seasons, season, isPending, error } = useCompetitions(career.id, wanted)

  return (
    <>
      <PageHeader title="Competitions" />
      {seasons.length > 0 && (
        <select
          aria-label="Season"
          value={season ?? ''}
          onChange={(e) => setParams({ season: e.target.value })}
          className="mb-4 min-h-11 rounded-lg border border-border bg-surface px-3 text-base md:text-sm"
        >
          {seasons.map((s) => (
            <option key={s.season} value={s.season}>
              {seasonLabel(s.season)}
            </option>
          ))}
        </select>
      )}
      {isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : error ? (
        <Placeholder>{error.message}</Placeholder>
      ) : !data ? (
        <Placeholder>
          Import your FM save to see your competitions.{' '}
          <Link to="/import" className="text-accent underline">
            Import
          </Link>
        </Placeholder>
      ) : (
        <div className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.competitions
            .map((c) => ({ c, info: compInfo(config, c) }))
            .sort(
              (x, y) =>
                ['league', 'cup', 'friendlies'].indexOf(x.info?.kind ?? 'cup') -
                ['league', 'cup', 'friendlies'].indexOf(y.info?.kind ?? 'cup'),
            )
            .map(({ c, info }) => {
              const mine = myFixtures(data, c)
              const played = mine.filter((f) => f.played)
              const last = played.at(-1)
              const next = mine.find((f) => !f.played)
              const table = info?.kind === 'league' ? leagueTable(c.fixtures) : []
              const row = table.find((r) => r.club === data.club)
              const form = played.slice(-5).map((f) => resultFor(f, data.club))
              return (
                <Link
                  key={c.id}
                  to={`/competitions/${c.databaseId}?season=${data.season}`}
                  className="group relative flex flex-col overflow-hidden card p-4 transition-colors hover:border-accent/40"
                >
                  <span
                    className="pointer-events-none absolute -top-16 -right-16 size-44 rounded-full bg-accent/10 blur-3xl transition-opacity group-hover:bg-accent/20"
                    aria-hidden
                  />
                  <div className="relative flex items-center gap-3">
                    <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-white/[0.04]">
                      <Emblem kind="comp" id={c.databaseId} className="size-10 object-contain" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-lg font-bold">{compLabel(config, c)}</h2>
                      <p className="text-xs text-muted">
                        {info
                          ? info.kind[0].toUpperCase() + info.kind.slice(1)
                          : 'Not named yet (Check in game)'}
                        {' · '}ID {c.databaseId}
                      </p>
                    </div>
                    {row ? (
                      <span className="text-right">
                        <span className="block text-3xl leading-none font-black text-accent tabular-nums">
                          {ordinal(row.position)}
                        </span>
                        <span className="text-[11px] text-muted tabular-nums">
                          {row.points} pts · of {table.length}
                        </span>
                      </span>
                    ) : (
                      <ChevronRight
                        className="size-5 text-muted transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    )}
                  </div>
                  {form.length > 0 && (
                    <div className="relative mt-3 flex gap-1" aria-label="Form, latest last">
                      {form.map((r, i) => (
                        <ResultBadge key={i} r={r} />
                      ))}
                    </div>
                  )}
                  <dl className="relative mt-3 grid gap-1.5 border-t border-white/5 pt-3 text-sm">
                    {last && (
                      <div className="flex items-center gap-2">
                        <dt className="w-10 text-xs text-muted">Last</dt>
                        <dd className="flex min-w-0 items-center gap-1.5">
                          <Emblem kind="club" id={last.homeId} className="size-4 object-contain" />
                          <span className="truncate">
                            {last.homeShort} <b className="tabular-nums">{scoreText(last)}</b>{' '}
                            {last.awayShort}
                          </span>
                          <Emblem kind="club" id={last.awayId} className="size-4 object-contain" />
                        </dd>
                      </div>
                    )}
                    {next && (
                      <div className="flex items-center gap-2">
                        <dt className="w-10 text-xs text-muted">Next</dt>
                        <dd className="flex min-w-0 items-center gap-1.5">
                          <Emblem kind="club" id={next.homeId} className="size-4 object-contain" />
                          <span className="truncate">
                            {next.homeShort} – {next.awayShort}
                          </span>
                          <Emblem kind="club" id={next.awayId} className="size-4 object-contain" />
                          <span className="shrink-0 text-xs text-muted">{next.date}</span>
                        </dd>
                      </div>
                    )}
                  </dl>
                </Link>
              )
            })}
        </div>
      )}
      <MatchAnalysis />
    </>
  )
}
