import { Trophy } from 'lucide-react'
import { clsx } from 'clsx'
import { Link } from 'react-router-dom'
import { Emblem } from '../components/Emblem'
import { PageHeader, Placeholder } from '../components/ui'
import type { Achievement } from '../competitions/records'
import { useAllCompetitions } from '../competitions/hooks'
import { achievements } from '../competitions/records'
import { seasonLabel } from '../competitions/view'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'

/** Trophies and final standings, worked out from the results of every saved season. */
export function Achievements() {
  const career = useCurrentCareer()
  const config = useConfig()
  const { data, isPending, error } = useAllCompetitions(career.id)
  const list = achievements(data, config)
  const trophies = list.filter((a) => a.trophy)
  const seasons = [...new Set(list.map((a) => a.season))].sort((a, b) => (b ?? 0) - (a ?? 0))

  return (
    <>
      <PageHeader title="Achievements" info="Trophies and final standings, from your results" />
      {isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : error ? (
        <Placeholder>{error.message}</Placeholder>
      ) : list.length === 0 ? (
        <Placeholder>
          Import your save to see your standings.{' '}
          <Link to="/import" className="text-accent underline">
            Import
          </Link>
        </Placeholder>
      ) : (
        <>
          <section className="relative mb-5 overflow-hidden card p-5">
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgb(251_191_36/0.14),transparent_60%)]"
              aria-hidden
            />
            <h2 className="relative mb-4 text-xs font-semibold tracking-widest text-amber-300 uppercase">
              Trophy cabinet
            </h2>
            {trophies.length === 0 ? (
              <div className="relative grid justify-items-center gap-2 py-6 text-center">
                <Trophy className="size-14 text-amber-300/25" aria-hidden />
                <p className="text-sm text-muted">
                  No trophies yet. They appear here when you win one.
                </p>
              </div>
            ) : (
              <ul className="relative grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
                {trophies.map((t, i) => (
                  <li key={i}>
                    <Link
                      to={`/competitions/${t.compDbId}?season=${t.season ?? ''}`}
                      className="grid justify-items-center gap-2 rounded-2xl border border-amber-400/30 bg-gradient-to-b from-amber-400/15 to-transparent px-3 py-4 text-center transition-colors hover:border-amber-400/60"
                    >
                      <span className="relative grid size-16 place-items-center">
                        <span
                          className="absolute inset-0 rounded-full bg-amber-400/20 blur-xl"
                          aria-hidden
                        />
                        <Emblem
                          kind="comp"
                          id={t.compDbId}
                          className="relative size-14 object-contain"
                          fallback
                        />
                        <Trophy
                          className="absolute -right-1 -bottom-1 size-6 text-amber-300 drop-shadow"
                          aria-hidden
                        />
                      </span>
                      <span className="text-sm font-bold">{t.competition}</span>
                      <span className="text-xs text-amber-200/80">
                        {t.season ? seasonLabel(t.season) : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <div className={clsx('grid gap-4', seasons.length > 1 && 'lg:grid-cols-2')}>
            {seasons.map((season) => (
              <section key={season} className="overflow-hidden card">
                <h2 className="border-b border-white/5 px-4 py-3 text-lg font-extrabold tracking-tight">
                  {season ? seasonLabel(season) : 'Season'}
                </h2>
                <div className="grid p-2">
                  {list
                    .filter((a) => a.season === season)
                    .map((a, i) => (
                      <Link
                        key={i}
                        to={`/competitions/${a.compDbId}?season=${season ?? ''}`}
                        className="flex min-h-12 items-center gap-3 rounded-xl px-2 text-sm hover:bg-surface-2"
                      >
                        <Emblem
                          kind="comp"
                          id={a.compDbId}
                          className="size-7 object-contain"
                          fallback
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">{a.competition}</span>
                        <span
                          className={clsx(
                            'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold',
                            medal(a),
                          )}
                        >
                          {a.trophy && <Trophy className="size-3.5" aria-hidden />}
                          {a.result}
                        </span>
                      </Link>
                    ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  )
}

/** Gold for a trophy, silver for second, bronze for third; muted while still in progress. */
function medal(a: Achievement) {
  if (a.trophy) return 'bg-amber-400/20 text-amber-300'
  if (!a.finished) return 'bg-white/5 text-muted'
  if (/^(2nd|Runners-up)/.test(a.result)) return 'bg-slate-300/15 text-slate-200'
  if (/^3rd/.test(a.result)) return 'bg-orange-400/15 text-orange-300'
  return 'bg-white/5 text-text'
}
