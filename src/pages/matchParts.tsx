import { clsx } from 'clsx'
import { Link } from 'react-router-dom'
import { Emblem } from '../components/Emblem'
import { Face } from '../components/Pictures'
import { Tooltip } from '../components/Tooltip'
import {
  lastName,
  playerOfMatch,
  ratingBg,
  scorerLines,
  startersOnPitch,
} from '../competitions/matchView'
import { EVENT, type Fixture, type ReportPlayer } from '../competitions/types'
import { extraTime, halfTime } from '../competitions/view'

/** Each side's colour on the match page (hero, timeline, pitch, stats). */
const SIDE = [
  { text: 'text-sky-300', bg: 'bg-sky-400', ring: 'ring-sky-300', soft: 'bg-sky-500/15' },
  { text: 'text-rose-300', bg: 'bg-rose-400', ring: 'ring-rose-300', soft: 'bg-rose-500/15' },
] as const

const RESULT_GLOW = {
  W: 'from-emerald-500/25',
  D: 'from-slate-400/20',
  L: 'from-red-500/25',
} as const

/** Scoreboard: crests, big score, how it ended, scorers under each team. */
export function MatchHero({
  f,
  comp,
  compName,
  homeName,
  awayName,
  shapes,
  result,
  backTo,
  home,
  away,
}: {
  /** Match report line-ups, to fill in assisters FM did not name on the goal. */
  home?: ReportPlayer[]
  away?: ReportPlayer[]
  f: Fixture
  comp: number | null
  compName: string
  homeName: string
  awayName: string
  shapes: { home: string | null; away: string | null }
  result: 'W' | 'D' | 'L' | null
  backTo: string
}) {
  const ht = halfTime(f)
  const aet = !f.pens && extraTime(f)
  const status = f.pens
    ? `Penalties ${f.pens[0]}–${f.pens[1]}`
    : aet
      ? 'After extra time'
      : f.played
        ? 'Full time'
        : 'Not played'
  const teams = [
    { name: homeName, id: f.homeId, shape: shapes.home, side: 0 as const },
    { name: awayName, id: f.awayId, shape: shapes.away, side: 1 as const },
  ]
  const winner =
    f.hg === null || f.ag === null
      ? null
      : f.hg !== f.ag
        ? f.hg > f.ag
          ? 0
          : 1
        : f.pens
          ? f.pens[0] > f.pens[1]
            ? 0
            : 1
          : null
  return (
    <section className="relative mb-4 overflow-hidden card">
      <div
        className={clsx(
          'pointer-events-none absolute inset-0 bg-gradient-to-b to-transparent to-70%',
          result ? RESULT_GLOW[result] : 'from-accent/10',
        )}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-full bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_60%)]"
        aria-hidden
      />
      <div className="relative px-4 pt-3 pb-4 sm:px-8">
        <Link
          to={backTo}
          className="mx-auto flex w-fit items-center gap-2 rounded-full bg-black/20 px-3 py-1 text-xs text-muted hover:text-text"
        >
          <Emblem kind="comp" id={comp} className="size-4 object-contain" />
          <span className="font-medium text-text">{compName}</span>
          {f.date && <span>· {f.date}</span>}
          {f.stadium && <span className="hidden sm:inline">· {f.stadium}</span>}
        </Link>

        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3 sm:gap-8">
          {teams.map((t, i) => {
            const team = (
              <div key={t.side} className="flex min-w-0 flex-col items-center gap-2 text-center">
                <span className="grid size-14 place-items-center sm:size-20">
                  <Emblem
                    kind="club"
                    id={t.id}
                    className="max-h-full max-w-full object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
                    fallback
                  />
                </span>
                <span
                  className={clsx(
                    'w-full truncate text-base font-bold sm:text-xl',
                    winner === t.side ? 'text-text' : winner === null ? 'text-text' : 'text-muted',
                  )}
                >
                  {t.name}
                </span>
                {t.shape && (
                  <span className={clsx('rounded-full px-2 py-px text-[11px]', SIDE[t.side].soft)}>
                    {t.shape}
                  </span>
                )}
              </div>
            )
            return i === 0 ? (
              team
            ) : (
              <div key="score-and-away" className="contents">
                <div className="flex flex-col items-center pt-2 sm:pt-4">
                  <div className="flex items-center gap-2 text-5xl leading-none font-black tracking-tight tabular-nums sm:gap-3 sm:text-6xl">
                    <span className={winner === 1 ? 'text-muted' : undefined}>{f.hg ?? '–'}</span>
                    <span className="text-3xl text-muted/60 sm:text-5xl">:</span>
                    <span className={winner === 0 ? 'text-muted' : undefined}>{f.ag ?? '–'}</span>
                  </div>
                  <span
                    className={clsx(
                      'mt-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase',
                      f.pens || aet ? 'bg-accent/20 text-accent' : 'bg-black/25 text-muted',
                    )}
                  >
                    {status}
                  </span>
                  {ht && (
                    <span className="mt-1.5 text-xs text-muted tabular-nums">
                      HT {ht[0]}–{ht[1]}
                    </span>
                  )}
                </div>
                {team}
              </div>
            )
          })}
        </div>

        <Scorers f={f} home={home} away={away} />
        {f.pens && <Shootout f={f} />}
      </div>
    </section>
  )
}

function Scorers({ f, home, away }: { f: Fixture; home?: ReportPlayer[]; away?: ReportPlayer[] }) {
  const sides = [scorerLines(f, 0, home), scorerLines(f, 1, away)]
  if (!sides[0].goals.length && !sides[1].goals.length) return null
  // Minutes face the middle, the scorer next to his minute, the assister on the outside:
  // home reads assister · scorer · minute, away minute · scorer · assister. Surnames; only
  // the assister gives way on a narrow screen.
  return (
    <div className="mt-3 grid grid-cols-2 gap-x-4 border-t border-white/5 pt-2.5 text-xs sm:text-sm">
      {sides.map(({ goals, unplaced }, side) => (
        <ul key={side} className="grid content-start gap-0.5">
          {goals.map((g, i) => (
            <li
              key={i}
              title={[g.scorer, g.assist && `assist ${g.assist}`].filter(Boolean).join(', ')}
              className={clsx(
                'flex min-w-0 items-baseline gap-1.5',
                side === 0 && 'flex-row-reverse',
              )}
            >
              <span className="shrink-0 font-semibold text-muted tabular-nums">{g.minute}</span>
              <span className="shrink-0 font-medium whitespace-nowrap">
                {lastName(g.scorer)}
                {g.tag && <span className="font-normal text-muted"> ({g.tag})</span>}
              </span>
              {g.assist && (
                <span className={clsx('min-w-0 truncate text-muted', side === 0 && 'text-right')}>
                  {lastName(g.assist)}
                </span>
              )}
            </li>
          ))}
          {unplaced.length > 0 && (
            <li className={clsx('truncate text-muted', side === 0 && 'text-right')}>
              Assists: {unplaced.map(([name, n]) => (n > 1 ? `${name} ${n}` : name)).join(', ')}
            </li>
          )}
        </ul>
      ))}
    </div>
  )
}

/** Penalty shoot-out as two rows of kicks. */
function Shootout({ f }: { f: Fixture }) {
  const kicks = (f.events ?? []).filter(([, t]) => t >= EVENT.kickScored)
  const sides = [0, 1].map((s) => kicks.filter(([side]) => side === s))
  return (
    <div className="mt-3 rounded-xl bg-surface-2/60 p-3">
      <p className="mb-2 text-center text-xs font-semibold tracking-wide text-accent uppercase">
        Penalty shoot-out {f.pens && `${f.pens[0]}–${f.pens[1]}`}
      </p>
      <div className="grid gap-1.5">
        {sides.map((list, side) => (
          <div key={side} className="flex items-center justify-center gap-1.5">
            {list.map((k, i) => (
              <Tooltip
                key={i}
                text={`${k[4] ?? 'Unknown'} ${k[1] === EVENT.kickScored ? 'scored' : 'missed'}`}
              >
                <span
                  className={clsx(
                    'grid size-6 place-items-center rounded-full text-[11px] font-bold',
                    k[1] === EVENT.kickScored
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-red-500/80 text-white',
                  )}
                >
                  {k[1] === EVENT.kickScored ? '✓' : '✕'}
                </span>
              </Tooltip>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Both starting elevens on one pitch, with ratings; benches underneath. */
export function MatchPitch({
  home,
  away,
  homeName,
  awayName,
  linkOf,
}: {
  home: ReportPlayer[]
  away: ReportPlayer[]
  homeName: string
  awayName: string
  linkOf: (p: ReportPlayer) => string | null
}) {
  const motm = playerOfMatch(home, away)
  const sides = [startersOnPitch(home), startersOnPitch(away)]
  if (sides[0].length < 11 && sides[1].length < 11) return null
  const dot = (p: ReportPlayer, side: 0 | 1, width: string) => {
    const link = linkOf(p)
    const rating =
      p.rating !== null ? (
        <span
          className={clsx(
            'rounded px-1 text-[10px] leading-4 font-bold text-slate-950 tabular-nums',
            ratingBg(p.rating),
          )}
        >
          {p.rating.toFixed(1)}
        </span>
      ) : null
    const body = (
      <span className="flex flex-col items-center" style={{ width }}>
        <span className="relative">
          <span
            className={clsx(
              'grid size-7 place-items-center overflow-hidden rounded-full bg-slate-900/80 ring-2 @2xl:size-8 @5xl:size-10',
              SIDE[side].ring,
            )}
          >
            <Face id={p.id} className="size-full object-cover" />
          </span>
          {RATING === 'face' && rating && (
            <span className="absolute -top-2 left-[calc(100%-6px)]">{rating}</span>
          )}
          {motm?.p === p && (
            <span
              className="absolute -top-2 -left-2.5 text-xs drop-shadow"
              title="Player of the match"
            >
              ⭐
            </span>
          )}
          <span className="absolute -bottom-1 -left-2 flex items-end gap-px text-[10px] leading-none">
            {p.off && (
              <span className="font-bold text-red-400 drop-shadow" title={`Off ${p.off}′`}>
                ↓
              </span>
            )}
            {Array.from({ length: p.goals }, (_, i) => (
              <span key={i}>⚽</span>
            ))}
          </span>
          <span className="absolute -right-2 -bottom-1 flex gap-0.5">
            {p.yellow > 0 && <span className="h-3 w-2 rounded-[2px] bg-yellow-400" />}
            {p.red > 0 && <span className="h-3 w-2 rounded-[2px] bg-red-500" />}
          </span>
        </span>
        <span
          className="mt-0.5 max-w-full truncate rounded bg-black/50 px-1 text-[11px] leading-4 font-medium tracking-tight text-white @5xl:text-xs"
          title={p.name ?? undefined}
        >
          {lastName(p.name ?? '?')}
        </span>
        {RATING === 'below' && rating && <span className="mt-px">{rating}</span>}
      </span>
    )
    return link ? (
      <Link to={link} className="hover:brightness-125">
        {body}
      </Link>
    ) : (
      body
    )
  }
  // Where each player stands (percent of the pitch), and how wide his name can be: up to
  // the nearest player standing at about the same height (labels never meet)
  const placed = (landscape: boolean) => {
    const list = sides.flatMap((team, side) =>
      team.map(({ p, x, y }) => {
        // Home attacks right (landscape) / up (portrait); away the other way
        const depth = y * 0.46 + 0.02
        const pos = landscape
          ? side === 0
            ? { left: depth, top: x }
            : { left: 1 - depth, top: 1 - x }
          : side === 0
            ? { left: x, top: 1 - depth }
            : { left: 1 - x, top: depth }
        return {
          p,
          side: side as 0 | 1,
          left: (0.04 + pos.left * 0.92) * 100,
          top: (0.07 + pos.top * 0.86) * 100,
        }
      }),
    )
    // Heights in the same unit as widths (percent of the pitch's width)
    const tall = landscape ? 68 / 105 : 140 / 68
    return list.map((a) => {
      const room = Math.min(
        ...list
          .filter((b) => b !== a && Math.abs(b.top - a.top) * tall < (landscape ? 7 : 10))
          .map((b) => Math.abs(b.left - a.left)),
        26,
      )
      return { ...a, width: Math.max(room - 1, 12) }
    })
  }
  const pitch = (landscape: boolean) => (
    <div
      className={clsx(
        // A container of its own: labels are sized from the pitch's width (cqw)
        '@container relative overflow-hidden rounded-xl bg-emerald-900/60',
        landscape ? 'hidden aspect-[105/68] @xl:block' : 'aspect-[68/140] @xl:hidden',
      )}
      style={{
        backgroundImage: landscape
          ? 'repeating-linear-gradient(90deg, rgba(255,255,255,0.035) 0 9.09%, transparent 9.09% 18.18%)'
          : 'repeating-linear-gradient(0deg, rgba(255,255,255,0.035) 0 9.09%, transparent 9.09% 18.18%)',
      }}
    >
      <PitchLines landscape={landscape} />
      {placed(landscape).map(({ p, side, left, top, width }, i) => (
        <span
          key={i}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${left}%`, top: `${top}%` }}
        >
          {dot(p, side, `min(8rem, ${width}cqw)`)}
        </span>
      ))}
    </div>
  )
  return (
    <section className="@container mb-4 card p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold">
        <span className={SIDE[0].text}>{homeName}</span>
        <span className="text-muted">Line-ups</span>
        <span className={SIDE[1].text}>{awayName}</span>
      </div>
      {pitch(true)}
      {pitch(false)}
      <div className="mt-3 grid grid-cols-2 gap-3">
        {[home, away].map((list, side) => (
          <Bench key={side} players={list} side={side as 0 | 1} linkOf={linkOf} />
        ))}
      </div>
    </section>
  )
}

function Bench({
  players,
  side,
  linkOf,
}: {
  players: ReportPlayer[]
  side: 0 | 1
  linkOf: (p: ReportPlayer) => string | null
}) {
  const used = players.filter((p) => !p.start && p.on).sort((a, b) => (a.on ?? 0) - (b.on ?? 0))
  const unused = players.filter((p) => !p.start && !p.on)
  return (
    <div className={clsx('min-w-0 text-xs', side === 1 && 'text-right')}>
      <p className="mb-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
        Substitutes
      </p>
      <ul className="grid gap-0.5">
        {used.map((p, i) => {
          const link = linkOf(p)
          return (
            <li
              key={i}
              className={clsx(
                'flex min-w-0 items-center gap-1.5',
                side === 1 && 'flex-row-reverse',
              )}
            >
              <span className="w-7 shrink-0 text-emerald-400 tabular-nums">{p.on}′</span>
              {link ? (
                <Link
                  to={link}
                  title={p.name ?? undefined}
                  className="min-w-0 truncate hover:text-accent"
                >
                  {lastName(p.name ?? '?')}
                </Link>
              ) : (
                <span title={p.name ?? undefined} className="min-w-0 truncate">
                  {lastName(p.name ?? '?')}
                </span>
              )}
              {p.goals > 0 && <span className="shrink-0">{'⚽'.repeat(p.goals)}</span>}
              {p.rating !== null && (
                <span
                  className={clsx(
                    'shrink-0 rounded px-1 text-[10px] leading-4 font-bold text-slate-950 tabular-nums',
                    ratingBg(p.rating),
                  )}
                >
                  {p.rating.toFixed(1)}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {unused.length > 0 && (
        <p className="mt-1.5 text-[11px] leading-snug text-muted">
          {unused.map((p) => lastName(p.name ?? '?')).join(', ')}
        </p>
      )}
    </div>
  )
}

const RATING: 'face' | 'below' = 'face'

/** Touchlines, halfway line, centre circle and boxes. */
function PitchLines({ landscape }: { landscape: boolean }) {
  return (
    <svg
      viewBox={landscape ? '0 0 105 68' : '0 0 68 140'}
      // Lines as thick across as along (vector-effect is not inherited, so on every shape)
      className="absolute inset-0 size-full [&>*]:[vector-effect:non-scaling-stroke]"
      fill="none"
      // Solid (not see-through), so where lines meet they don't show darker or lighter
      stroke="#3b6f5f"
      strokeWidth="1.5"
      aria-hidden
    >
      {landscape ? (
        <>
          <rect x="1" y="1" width="103" height="66" />
          <line x1="52.5" y1="1" x2="52.5" y2="67" />
          <circle cx="52.5" cy="34" r="9.15" />
          <rect x="1" y="13.85" width="16.5" height="40.3" />
          <rect x="87.5" y="13.85" width="16.5" height="40.3" />
          <rect x="1" y="24.85" width="5.5" height="18.3" />
          <rect x="98.5" y="24.85" width="5.5" height="18.3" />
        </>
      ) : (
        <>
          <rect x="1" y="1" width="66" height="138" />
          <line x1="1" y1="70" x2="67" y2="70" />
          <circle cx="34" cy="70" r="9.15" />
          <rect x="13.85" y="1" width="40.3" height="16.5" />
          <rect x="13.85" y="122.5" width="40.3" height="16.5" />
          <rect x="24.85" y="1" width="18.3" height="5.5" />
          <rect x="24.85" y="133.5" width="18.3" height="5.5" />
        </>
      )}
    </svg>
  )
}

/** The best-rated player of the match, big. */
export function PlayerOfMatch({
  home,
  away,
  teamName,
  linkOf,
  against,
}: {
  home: ReportPlayer[]
  away: ReportPlayer[]
  /** Goals each side conceded (home, away). */
  against: [number | null, number | null]
  teamName: (side: 0 | 1) => string
  linkOf: (p: ReportPlayer) => string | null
}) {
  const best = playerOfMatch(home, away)
  if (!best) return null
  const { p, side } = best
  const link = linkOf(p)
  const conceded = side === 0 ? against[0] : against[1]
  const pct = (done: number, all: number) => (all ? `${Math.round((done / all) * 100)}%` : '–')
  const keeper = p.pos === 'GK'
  const defender = ['DL', 'DC', 'DR', 'WBL', 'WBR', 'DM'].includes(p.pos ?? '')
  // A keeper's line has no shots or goals: show what the report has for him
  const stats: [string, string | number][] = keeper
    ? [
        ['Conceded', conceded ?? '–'],
        ['Clean sheet', conceded === 0 ? 'Yes' : 'No'],
        ['Passes', p.passes ? `${p.passesDone}/${p.passes}` : 0],
        ['Pass %', pct(p.passesDone, p.passes)],
        ['Headers', p.aerials ? `${p.headersWon}/${p.aerials}` : 0],
        ['Tackles', p.tackles ? `${p.tacklesWon}/${p.tackles}` : 0],
      ]
    : defender
      ? [
          ['Tackles', p.tackles ? `${p.tacklesWon}/${p.tackles}` : 0],
          ['Headers', p.aerials ? `${p.headersWon}/${p.aerials}` : 0],
          ['Pass %', pct(p.passesDone, p.passes)],
          ['Goals', p.goals],
          ['Assists', p.assists],
          ['Shots', p.shots ? `${p.onTarget}/${p.shots}` : 0],
        ]
      : [
          ['Goals', p.goals],
          ['Assists', p.assists],
          ['Shots', p.shots ? `${p.onTarget}/${p.shots}` : 0],
          ['xG', p.xg.toFixed(2)],
          ['Pass %', pct(p.passesDone, p.passes)],
          ['Tackles', p.tackles ? `${p.tacklesWon}/${p.tackles}` : 0],
        ]
  const name = link ? (
    <Link to={link} className="hover:text-accent">
      {p.name}
    </Link>
  ) : (
    p.name
  )
  return (
    <section className="@container relative mb-4 overflow-hidden rounded-2xl border border-amber-400/30 bg-surface p-4">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-amber-400/15 via-transparent to-transparent"
        aria-hidden
      />
      <div className="relative flex items-center gap-4">
        <span className="relative shrink-0">
          <span className="grid size-16 place-items-center overflow-hidden rounded-full bg-surface-2 ring-2 ring-amber-400/70">
            <Face id={p.id} className="size-full object-cover" />
          </span>
          <span
            className={clsx(
              'absolute -right-2 -bottom-1 rounded-md px-1.5 text-sm font-black text-slate-950 tabular-nums shadow',
              ratingBg(p.rating),
            )}
          >
            {p.rating?.toFixed(1)}
          </span>
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-widest text-amber-300 uppercase">
            ⭐ Player of the match
          </p>
          <p className="truncate text-lg font-bold">{name}</p>
          <p className={clsx('truncate text-xs', SIDE[side].text)}>{teamName(side)}</p>
        </div>
      </div>
      <dl className="relative mt-3 grid grid-cols-3 gap-2 @lg:grid-cols-6">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-lg bg-black/20 px-2 py-1.5 text-center">
            <dd className="text-base font-bold tabular-nums">{value}</dd>
            <dt className="text-[10px] tracking-wide text-muted uppercase">{label}</dt>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** The next best ratings after the player of the match, both teams. */
export function TopRated({
  home,
  away,
  linkOf,
  count = 6,
}: {
  home: ReportPlayer[]
  away: ReportPlayer[]
  linkOf: (p: ReportPlayer) => string | null
  count?: number
}) {
  const all = [
    ...home.map((p) => ({ p, side: 0 as const })),
    ...away.map((p) => ({ p, side: 1 as const })),
  ]
    .filter(({ p }) => p.rating !== null)
    .sort((a, b) => b.p.rating! - a.p.rating!)
    .slice(1, count + 1)
  if (!all.length) return null
  return (
    <section className="mb-4 card p-4">
      <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Top ratings</h2>
      <ol className="grid gap-1">
        {all.map(({ p, side }, i) => {
          const link = linkOf(p)
          return (
            <li key={`${side}-${p.id}-${i}`} className="flex min-h-9 items-center gap-2.5 text-sm">
              <span className="w-4 shrink-0 text-right text-xs text-muted tabular-nums">
                {i + 2}
              </span>
              <span
                className={clsx(
                  'grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-2 ring-1',
                  SIDE[side].ring,
                )}
              >
                <Face id={p.id} className="size-full object-cover" />
              </span>
              {link ? (
                <Link to={link} className="min-w-0 flex-1 truncate hover:text-accent">
                  {p.name}
                </Link>
              ) : (
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
              )}
              <span className="shrink-0 text-xs">
                {'⚽'.repeat(p.goals)}
                {p.assists > 0 && (
                  <span className="ml-1 text-muted">{p.assists > 1 ? `${p.assists}×` : ''}A</span>
                )}
              </span>
              <span
                className={clsx(
                  'w-9 shrink-0 rounded-md text-center text-xs leading-5 font-bold text-slate-950 tabular-nums',
                  ratingBg(p.rating),
                )}
              >
                {p.rating!.toFixed(1)}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
