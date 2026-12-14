import { clsx } from 'clsx'
import { Link } from 'react-router-dom'
import type { PlayerRow } from '../data/db'
import { seasonText } from '../data/seasons'
import { TEXT, useUrlState } from '../lib/urlState'
import { caBase, caBaseText, caChoices, latestSeason } from '../world/caHistory'
import { useCaHistory } from '../world/hooks'
import { Card, Placeholder, Stat } from './ui'
import { formatDate } from '../lib/format'

const day = (iso: string | null) => formatDate(iso) ?? '?'

/** Signed CA change, coloured: "+12", "−3", "0". */
export function CaChange({ diff, className }: { diff: number; className?: string }) {
  return (
    <span
      className={clsx(
        'tabular-nums',
        diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-red-400' : 'text-muted',
        className,
      )}
    >
      {diff > 0 ? '+' : diff < 0 ? '−' : ''}
      {Math.abs(diff)}
    </span>
  )
}

/** Your squad's CA now against the end of an earlier season, biggest gains first. */
export function CaSwings({ careerId, players }: { careerId: string; players: PlayerRow[] }) {
  const { data: history, isPending } = useCaHistory(careerId)
  const [since, setSince] = useUrlState('since', '', TEXT)
  const now = latestSeason(history)
  const options = caChoices(history, now)
  const base = caBase(history, now, since)

  // (Memoized by the React Compiler)
  const rows = !base
    ? []
    : players
        .filter((p) => p.in_squad && p.fm_uid != null && Number(p.extra.CA) > 0)
        .map((p) => {
          const ca = Number(p.extra.CA)
          const then = base.ca.get(p.fm_uid!) ?? null
          return { p, ca, then, diff: then === null ? null : ca - then }
        })
        .sort((a, b) => (b.diff ?? -999) - (a.diff ?? -999) || b.ca - a.ca)

  if (isPending) return null
  if (!base)
    return (
      <Placeholder>
        CA swings start with your next save import: from then on each import keeps every
        player&apos;s CA, and you see who went up or down since the start of the season (and, from
        next season, since the end of the last one).
      </Placeholder>
    )

  const known = rows.filter((r) => r.diff !== null)
  const up = known.filter((r) => r.diff! > 0).length
  const down = known.filter((r) => r.diff! < 0).length
  const total = known.reduce((s, r) => s + r.diff!, 0)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted">
        CA now against
        {options.length > 1 ? (
          <select
            aria-label="Compared with"
            value={base.start ? 'start' : String(base.season)}
            onChange={(e) => setSince(e.target.value)}
            className="min-h-10 rounded-lg border border-border bg-surface px-3 text-sm text-text"
          >
            {options.map((c) => (
              <option key={c.value} value={c.value}>
                {caBaseText(c, seasonText)}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-text">{caBaseText(base, seasonText)}</span>
        )}
        <span>
          (your {base.start ? 'first' : 'last'} import of it, {day(base.at)})
        </span>
      </div>
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Stat label="Improved" value={<span className="text-emerald-400">{up}</span>} />
        <Stat label="Declined" value={<span className="text-red-400">{down}</span>} />
        <Stat label="Squad total" value={<CaChange diff={total} />} />
      </div>
      <ul className="grid gap-2">
        {rows.map(({ p, ca, then, diff }) => (
          <li key={p.id}>
            <Card className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <Link to={`/squad/${p.id}`} className="font-semibold hover:text-accent">
                  {p.name}
                </Link>
                <p className="text-xs text-muted">
                  {[p.positions, p.age && `${p.age} yrs`].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className="shrink-0 text-sm text-muted tabular-nums">
                {then === null ? `new · ${ca}` : `${then} → ${ca}`}
              </span>
              {diff === null ? (
                <span className="w-12 shrink-0 text-right text-muted">–</span>
              ) : (
                <CaChange diff={diff} className="w-12 shrink-0 text-right text-xl font-semibold" />
              )}
            </Card>
          </li>
        ))}
      </ul>
    </>
  )
}
