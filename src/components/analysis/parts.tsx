import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ppg, record, type Game, type Group } from '../../competitions/analysis'
import type { CompetitionKind } from '../../competitions/types'
import { Check, ChevronDown } from 'lucide-react'
import { formatDate } from '../../lib/format'
import { ResultBadge } from '../../pages/competitionParts'
import { InfoTip } from '../ChartFrame'
import { Emblem } from '../Emblem'
import { Popover } from '../filters/FilterBar'
import { Card } from '../ui'

export const matchHref = (g: Game) =>
  `/competitions/${g.compDbId}/match/${g.key}?season=${g.season ?? ''}`

/** A card with a title and an (i) explanation. */
export function AnalysisCard({
  title,
  info,
  right,
  className,
  children,
}: {
  title: string
  info?: ReactNode
  right?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <Card className={clsx('min-w-0', className)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1 font-semibold">
          {title}
          {info && <InfoTip text={info} label={`About ${title}`} />}
        </h3>
        {right}
      </div>
      {children}
    </Card>
  )
}

/** Games as a short list: each opens its match. */
export function GameList({ games }: { games: Game[] }) {
  return (
    <ul className="grid gap-0.5 text-sm">
      {games.map((g) => (
        <li key={g.key}>
          <Link
            to={matchHref(g)}
            className="flex min-h-10 items-center gap-2 rounded-lg px-1.5 hover:bg-surface-2"
          >
            <span className="w-20 shrink-0 text-xs text-muted tabular-nums">
              {formatDate(g.date)}
            </span>
            <span className="w-4 shrink-0 text-xs text-muted">{g.home ? 'H' : 'A'}</span>
            <Emblem kind="club" id={g.opponent.crest} className="size-4 shrink-0 object-contain" />
            <span className="min-w-0 flex-1 truncate">{g.opponent.name}</span>
            <b className="shrink-0 tabular-nums">
              {g.gf}–{g.ga}
            </b>
            <ResultBadge r={g.result} />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** A button that opens the list of its games. */
export function GamesButton({
  games,
  title,
  className,
  children,
}: {
  games: Game[]
  title: string
  className?: string
  children: ReactNode
}) {
  if (!games.length) return <div className={className}>{children}</div>
  return (
    <Popover
      portal
      title={title}
      panelClassName="md:w-[26rem]"
      button={(open, toggle) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className={clsx(
            'w-full rounded-lg text-left hover:bg-surface-2',
            open && 'bg-surface-2',
            className,
          )}
        >
          {children}
        </button>
      )}
    >
      <p className="mb-1 hidden px-1.5 text-xs font-semibold text-muted md:block">
        {title} · {games.length} game{games.length === 1 ? '' : 's'}
      </p>
      <GameList games={games} />
    </Popover>
  )
}

// Phones: narrower number columns, so the labels have room
const COLS =
  'grid-cols-[minmax(0,1fr)_1.5rem_3.75rem_3.5rem_2.25rem] whitespace-nowrap gap-1.5 md:grid-cols-[minmax(0,1fr)_2rem_5.5rem_3.5rem_2.5rem] md:gap-2'

const ppgText = (games: Game[]) => ppg(games)?.toFixed(2) ?? '–'

/** Groups as rows of a record (P, W, D, L, goals, points per game); a row opens its games. */
export function GroupRows({ groups, empty }: { groups: Group[]; empty?: string }) {
  const shown = groups.filter((g) => g.games.length > 0)
  if (!shown.length) return <p className="text-sm text-muted">{empty ?? 'No games.'}</p>
  return (
    <div className="text-sm tabular-nums">
      <div className={clsx('grid px-1.5 pb-1 text-[11px] text-muted', COLS)}>
        <span />
        <span className="text-right">P</span>
        <span className="text-right">W D L</span>
        <span className="text-right">Goals</span>
        <span className="text-right" title="Points per game">
          PPG
        </span>
      </div>
      {shown.map((g) => {
        const r = record(g.games)
        return (
          <GamesButton
            key={g.label}
            games={g.games}
            title={g.label}
            className={clsx('grid min-h-9 items-center border-t border-border px-1.5', COLS)}
          >
            <span className="py-1 leading-tight whitespace-normal md:truncate" title={g.hint}>
              {g.label}
            </span>
            <span className="text-right text-muted">{r.played}</span>
            <span className="text-right">
              <span className="text-emerald-400">{r.won}</span> <span>{r.drawn}</span>{' '}
              <span className="text-red-400">{r.lost}</span>
            </span>
            <span className="text-right text-muted">
              {r.gf}–{r.ga}
            </span>
            <span className="text-right">{ppgText(g.games)}</span>
          </GamesButton>
        )
      })}
    </div>
  )
}

export const KINDS: CompetitionKind[] = ['league', 'cup', 'friendlies']

export interface CompOption {
  id: string
  name: string
  kind: CompetitionKind
  dbId: number | null
  games: number
}

/** Several competitions at once (none ticked: all of them), with quick picks. */
export function CompPicker({
  options,
  value,
  onChange,
}: {
  options: CompOption[]
  value: string[]
  onChange: (v: string[]) => void
}) {
  const on = new Set(value)
  const label = !value.length
    ? 'All competitions'
    : value.length === 1
      ? (options.find((o) => o.id === value[0])?.name ?? '1 competition')
      : `${value.length} competitions`
  const toggle = (id: string) =>
    onChange(on.has(id) ? value.filter((v) => v !== id) : [...value, id])
  const competitive = options.filter((o) => o.kind !== 'friendlies').map((o) => o.id)
  const quick = (text: string, ids: string[]) => (
    <button
      type="button"
      onClick={() => onChange(ids.length === options.length ? [] : ids)}
      className="min-h-9 rounded-lg border border-border px-2.5 text-sm hover:bg-surface-2"
    >
      {text}
    </button>
  )
  return (
    <Popover
      title="Competitions"
      align="right"
      button={(open, toggleOpen) => (
        <button
          type="button"
          aria-label="Competitions"
          aria-expanded={open}
          onClick={toggleOpen}
          className={clsx(
            'flex min-h-9 max-w-56 items-center gap-1.5 rounded-lg border bg-surface-2 px-2 text-sm',
            value.length ? 'border-accent/60' : 'border-border',
          )}
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      )}
    >
      <div className="mb-2 flex flex-wrap gap-1.5">
        {quick('All', [])}
        {competitive.length > 0 &&
          competitive.length < options.length &&
          quick('No friendlies', competitive)}
      </div>
      <ul className="grid gap-0.5">
        {options.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              role="checkbox"
              aria-checked={on.has(o.id)}
              onClick={() => toggle(o.id)}
              className="flex min-h-10 w-full items-center gap-2 rounded-lg px-1.5 text-left text-sm hover:bg-surface-2"
            >
              <span
                className={clsx(
                  'grid size-5 shrink-0 place-items-center rounded border',
                  on.has(o.id) ? 'border-accent bg-accent text-black' : 'border-border',
                )}
              >
                {on.has(o.id) && <Check className="size-3.5" aria-hidden />}
              </span>
              <Emblem kind="comp" id={o.dbId} className="size-5 shrink-0 object-contain" />
              <span className="min-w-0 flex-1 truncate">{o.name}</span>
              <span className="shrink-0 text-xs text-muted tabular-nums">{o.games}</span>
            </button>
          </li>
        ))}
      </ul>
    </Popover>
  )
}
