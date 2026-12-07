import { clsx } from 'clsx'
import { Link } from 'react-router-dom'
import { Crest } from '../components/Crest'
import { Emblem } from '../components/Emblem'
import { NotesPanel } from '../components/NotesPanel'
import { Face } from '../components/Pictures'
import { SectionLinks } from '../components/SectionLinks'
import { ImportButton } from '../components/ui'
import { useCompetitions } from '../competitions/hooks'
import {
  ordinal,
  playerSeasons,
  seasonSummary,
  type MyGame,
  type PlayerSeason,
} from '../competitions/season'
import type { CompetitionsFile } from '../competitions/types'
import { compLabel, fixtureKey, resultFor, seasonLabel } from '../competitions/view'
import { usePlayers } from '../data/hooks'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { useChecks } from '../lib/useChecks'

const FORM_COLOR = {
  W: 'bg-emerald-500 text-slate-950',
  D: 'bg-slate-500 text-white',
  L: 'bg-red-500 text-white',
} as const

export function Dashboard() {
  const career = useCurrentCareer()
  const config = useConfig()
  const { data } = usePlayers(career.id)
  const { data: comps } = useCompetitions(career.id, null)
  const squad = (data ?? []).filter((p) => p.in_squad)
  const checks = useChecks()
  const kits = (
    [
      ['Home', career.kit_home_url],
      ['Away', career.kit_away_url],
      ['Third', career.kit_third_url],
    ] as [string, string | null][]
  ).filter((k): k is [string, string] => !!k[1])
  const summary = comps ? seasonSummary(comps, config) : null
  const players = comps ? playerSeasons(comps, config) : []
  // Enough games to count among the best ratings: 40% of the most anyone played (at least 1)
  const minApps = Math.max(1, Math.round(Math.max(0, ...players.map((p) => p.apps)) * 0.4))
  const squadId = new Map((data ?? []).map((p) => [p.fm_uid, p.id]))
  const playerLink = (uid: number) =>
    squadId.get(uid) ? `/squad/${squadId.get(uid)}` : `/world/${uid}`

  return (
    <>
      {/* Club banner: crest, season, league place, record and form */}
      <section className="relative mb-4 overflow-hidden card p-5 sm:p-6">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgb(34_197_94/0.16),transparent_55%)]"
          aria-hidden
        />
        <div className="relative flex flex-wrap items-center gap-5">
          <Crest
            url={career.crest_url}
            className="size-16 drop-shadow-[0_6px_16px_rgba(0,0,0,0.6)] sm:size-24"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              {comps?.season ? `Season ${seasonLabel(comps.season)}` : career.current_season}
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight break-words sm:text-4xl">
              {career.club}
            </h1>
            {summary && (
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                {summary.league && (
                  <Link
                    to={`/competitions/${summary.league.comp.databaseId}?season=${comps?.season ?? ''}`}
                    className="flex items-center gap-1.5 hover:text-accent"
                  >
                    <Emblem
                      kind="comp"
                      id={summary.league.comp.databaseId}
                      className="size-5 object-contain"
                    />
                    <span className="font-bold">{ordinal(summary.league.row.position)}</span>
                    <span className="text-muted">
                      in {compLabel(config, summary.league.comp)} · {summary.league.row.points} pts
                    </span>
                  </Link>
                )}
                <span className="text-muted tabular-nums">
                  <span className="font-semibold text-emerald-400">{summary.record.W}W</span>{' '}
                  <span className="font-semibold text-text">{summary.record.D}D</span>{' '}
                  <span className="font-semibold text-red-400">{summary.record.L}L</span> ·{' '}
                  {summary.record.gf}–{summary.record.ga}
                </span>
                {summary.last.length > 0 && (
                  <span className="flex gap-1" aria-label="Form, latest last">
                    {summary.last.map((g) => {
                      const r = resultFor(g.f, comps!.club)!
                      return (
                        <span
                          key={fixtureKey(g.f) + g.comp.id}
                          title={`${g.f.homeShort} ${g.f.hg}–${g.f.ag} ${g.f.awayShort}`}
                          className={clsx(
                            'grid size-6 place-items-center rounded-md text-[11px] font-bold',
                            FORM_COLOR[r],
                          )}
                        >
                          {r}
                        </span>
                      )
                    })}
                  </span>
                )}
              </div>
            )}
          </div>
          {kits.length > 0 && (
            <div className="hidden gap-3 sm:flex">
              {kits.map(([label, url]) => (
                <figure key={label} className="grid justify-items-center gap-1">
                  <img src={url} alt={label} className="size-14 object-contain" />
                  <figcaption className="text-[11px] text-muted">{label}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
      </section>

      {squad.length === 0 && <Welcome />}
      <SectionLinks />
      {checks.total > 0 && (
        <Link
          to="/check"
          className="mb-4 flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm"
        >
          <span>
            <strong>{checks.total}</strong> {checks.total === 1 ? 'thing' : 'things'} the app could
            not work out. Look them up in FM so it learns.
          </span>
          <span className="shrink-0 font-semibold text-amber-300">Check in game →</span>
        </Link>
      )}

      {summary && comps && (summary.next || summary.last.length > 0) && (
        <div className="mb-4 grid gap-4 md:grid-cols-2">
          {summary.next && <GameCard title="Next match" g={summary.next} file={comps} />}
          {summary.last.length > 0 && (
            <GameCard title="Last result" g={summary.last.at(-1)!} file={comps} />
          )}
        </div>
      )}

      {players.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <Leaders
            title="Top scorers"
            players={[...players]
              .filter((p) => p.goals + p.assists > 0)
              .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
              .slice(0, 5)}
            value={(p) => p.goals}
            detail={(p) =>
              `${p.assists} ${p.assists === 1 ? 'assist' : 'assists'} · ${p.apps} apps`
            }
            link={playerLink}
          />
          <Leaders
            title="Best ratings"
            players={players
              .filter((p) => p.rating !== null && p.apps >= minApps)
              .sort((a, b) => b.rating! - a.rating!)
              .slice(0, 5)}
            value={(p) => p.rating!.toFixed(2)}
            detail={(p) => `${p.apps} apps · ${p.goals} ${p.goals === 1 ? 'goal' : 'goals'}`}
            link={playerLink}
          />
        </div>
      )}

      <div className="mt-4">
        <NotesPanel limit={8} />
      </div>
    </>
  )
}

/** A new career with nothing imported: what one import brings in, and the button to do it. */
function Welcome() {
  return (
    <section className="mb-4 card p-5 sm:p-6">
      <h2 className="text-lg font-bold">Bring in your save</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        One import of your FM save fills the whole app. Import again whenever you want it up to
        date: development, CA swings and season history build up with every import.
      </p>
      <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Squad', 'Attributes, positions, contracts, plans and season stats'],
          ['Staff and scouting', 'Your staff, their ratings and your scouting network'],
          ['Tactics and training', 'Your tactics, schedules and individual focuses'],
          ['World and competitions', 'Every player in the game, tables, fixtures and results'],
        ].map(([title, text]) => (
          <li key={title} className="rounded-xl border border-border bg-surface-2/40 p-3">
            <span className="block font-semibold">{title}</span>
            <span className="block text-xs text-muted">{text}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <ImportButton />
      </div>
    </section>
  )
}

/** One game as a card: competition, both crests, score or kick-off date; opens the match. */
function GameCard({ title, g, file }: { title: string; g: MyGame; file: CompetitionsFile }) {
  const config = useConfig()
  const { f, comp } = g
  const r = f.played ? resultFor(f, file.club) : null
  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <span className="font-semibold tracking-wider uppercase">{title}</span>
        <span className="flex min-w-0 items-center gap-1.5">
          <Emblem kind="comp" id={comp.databaseId} className="size-4 object-contain" />
          <span className="truncate">
            {compLabel(config, comp)} · {f.date}
          </span>
        </span>
      </div>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        {[
          { id: f.homeId, name: f.homeShort ?? f.homeName, mine: f.home === file.club },
          null,
          { id: f.awayId, name: f.awayShort ?? f.awayName, mine: f.away === file.club },
        ].map((t, i) =>
          t ? (
            <span key={i} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
              <Emblem kind="club" id={t.id} className="size-10 object-contain" fallback />
              <span
                className={clsx(
                  'w-full truncate text-sm font-semibold sm:text-base',
                  t.mine ? 'text-text' : 'text-muted',
                )}
              >
                {t.name}
              </span>
            </span>
          ) : (
            <span
              key={i}
              className={clsx(
                'rounded-lg px-3 py-1 text-2xl font-extrabold tabular-nums',
                r ? FORM_COLOR[r] : 'bg-surface-2 text-base font-semibold text-muted',
              )}
            >
              {f.played ? `${f.hg}–${f.ag}` : (f.time ?? 'vs')}
            </span>
          ),
        )}
      </div>
    </>
  )
  return f.played ? (
    <Link
      to={`/competitions/${comp.databaseId}/match/${fixtureKey(f)}?season=${file.season ?? ''}`}
      className="block card p-4 transition-colors hover:border-accent/40"
    >
      {body}
    </Link>
  ) : (
    <section className="card p-4">{body}</section>
  )
}

/** A short ranking with faces: the leader big, the rest in rows. */
function Leaders({
  title,
  players,
  value,
  detail,
  link,
}: {
  title: string
  players: PlayerSeason[]
  value: (p: PlayerSeason) => string | number
  detail: (p: PlayerSeason) => string
  link: (uid: number) => string
}) {
  if (!players.length) return null
  const [top, ...rest] = players
  return (
    <section className="overflow-hidden card">
      <Link
        to={link(top.uniqueId)}
        className="relative flex items-center gap-4 bg-gradient-to-r from-accent/15 to-transparent p-4 hover:from-accent/20"
      >
        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-2 ring-2 ring-accent/60">
          <Face id={top.uniqueId} className="size-full object-cover" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold tracking-wider text-accent uppercase">
            {title}
          </span>
          <span className="block truncate text-lg font-bold">{top.name}</span>
          <span className="block text-xs text-muted">{detail(top)}</span>
        </span>
        <span className="text-4xl font-black tabular-nums">{value(top)}</span>
      </Link>
      <ol className="grid px-4 pb-2">
        {rest.map((p, i) => (
          <li key={p.uniqueId} className="border-t border-white/5 first:border-0">
            <Link
              to={link(p.uniqueId)}
              className="flex min-h-11 items-center gap-3 text-sm hover:text-accent"
            >
              <span className="w-4 text-right text-xs text-muted tabular-nums">{i + 2}</span>
              <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-2">
                <Face id={p.uniqueId} className="size-full object-cover" />
              </span>
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="hidden text-xs text-muted sm:inline">{detail(p)}</span>
              <span className="w-10 text-right font-bold tabular-nums">{value(p)}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}
