import { clsx } from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BANDS, form, goalTiming, type Game } from '../../competitions/analysis'
import { formatDate } from '../../lib/format'
import { matchHref } from './parts'

const FOR = 'bg-emerald-400'
const AGAINST = 'bg-red-400'

/** Goals for and against in 15-minute blocks, as paired bars with the counts under them. */
export function GoalTimingChart({ games }: { games: Game[] }) {
  const t = goalTiming(games)
  // Extra time only when some game had it
  const bands = BANDS.map((label, i) => ({ label, f: t.for[i], a: t.against[i] })).filter(
    (b, i) => i < 6 || b.f + b.a > 0,
  )
  const max = Math.max(1, ...bands.flatMap((b) => [b.f, b.a]))
  if (!t.games) return <p className="text-sm text-muted">No goal times in these games.</p>
  return (
    <div>
      <div className="mb-2 flex gap-3 text-xs text-muted">
        <span className="flex items-center gap-1">
          <span className={clsx('size-2.5 rounded-sm', FOR)} /> Scored
        </span>
        <span className="flex items-center gap-1">
          <span className={clsx('size-2.5 rounded-sm', AGAINST)} /> Conceded
        </span>
      </div>
      <div className="flex h-52 items-end gap-1.5 border-b border-border">
        {bands.map((b) => (
          <div
            key={b.label}
            className="flex h-full flex-1 items-end justify-center gap-0.5"
            title={`${b.label}′: scored ${b.f}, conceded ${b.a}`}
          >
            <span
              className={clsx('w-1/3 max-w-4 rounded-t', FOR)}
              style={{ height: `${(b.f / max) * 100}%` }}
            />
            <span
              className={clsx('w-1/3 max-w-4 rounded-t', AGAINST)}
              style={{ height: `${(b.a / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5 text-center text-[11px] tabular-nums">
        {bands.map((b) => (
          <div key={b.label} className="min-w-0 flex-1">
            <div className="truncate text-muted">{b.label}</div>
            <div>
              <span className="text-emerald-400">{b.f}</span>–
              <span className="text-red-400">{b.a}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Form over time: the average of the last games (points per game, or xG difference), with a
 * mark where the tactic in your match log changed. A point opens its game.
 */
export function FormChart({
  games,
  metric,
  window,
  tacticName,
}: {
  games: Game[]
  metric: 'ppg' | 'xg'
  window: number
  tacticName: (id: string) => string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(600)
  const [hover, setHover] = useState<number | null>(null)
  const navigate = useNavigate()
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const points = form(games, window)
    .map((p) => ({ ...p, v: metric === 'ppg' ? p.ppg : p.xgDiff }))
    .filter((p): p is typeof p & { v: number } => p.v !== null)
  const H = 200
  const pad = { l: 34, r: 12, t: 18, b: 22 }
  const [lo, hi] =
    metric === 'ppg'
      ? [0, 3]
      : (() => {
          const m = Math.max(1, ...points.map((p) => Math.abs(p.v)))
          return [-Math.ceil(m), Math.ceil(m)]
        })()
  const x = (i: number) =>
    pad.l + (points.length > 1 ? (i / (points.length - 1)) * (W - pad.l - pad.r) : 0)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const ticks = metric === 'ppg' ? [0, 1, 2, 3] : [lo, lo / 2, 0, hi / 2, hi]
  const h = hover !== null ? points[hover] : null
  const fmt = (v: number) =>
    metric === 'ppg' ? v.toFixed(2) : `${v > 0 ? '+' : ''}${v.toFixed(2)}`
  if (points.length < 2)
    return (
      <div ref={box}>
        <p className="text-sm text-muted">Not enough games.</p>
      </div>
    )
  return (
    <div ref={box} className="relative">
      <svg
        width={W}
        height={H}
        className="block touch-none"
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = e.clientX - r.left
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (points.length - 1))
          setHover(Math.max(0, Math.min(points.length - 1, i)))
        }}
        onClick={() => h && navigate(matchHref(h.game))}
        role="img"
        aria-label={metric === 'ppg' ? 'Points per game over time' : 'xG difference over time'}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(t)}
              y2={y(t)}
              className={t === 0 && metric === 'xg' ? 'stroke-muted/60' : 'stroke-border'}
              strokeWidth={1}
            />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="fill-muted text-[10px]">
              {metric === 'ppg' ? t : t.toFixed(1)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          p.tacticChange ? (
            <g key={`t${i}`}>
              <line
                x1={x(i)}
                x2={x(i)}
                y1={pad.t - 4}
                y2={H - pad.b}
                className="stroke-amber-300/70"
                strokeDasharray="3 3"
              />
              <text
                x={x(i) + 3}
                y={pad.t - 6}
                className="fill-amber-200 text-[10px]"
                textAnchor={x(i) > W - 120 ? 'end' : 'start'}
              >
                {tacticName(p.tacticChange)}
              </text>
            </g>
          ) : null,
        )}
        <polyline
          fill="none"
          className="stroke-accent"
          strokeWidth={2}
          strokeLinejoin="round"
          points={points.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')}
        />
        {h && (
          <>
            <line
              x1={x(hover!)}
              x2={x(hover!)}
              y1={pad.t}
              y2={H - pad.b}
              className="stroke-muted/50"
            />
            <circle
              cx={x(hover!)}
              cy={y(h.v)}
              r={5}
              className="fill-accent stroke-surface"
              strokeWidth={2}
            />
          </>
        )}
        <text x={pad.l} y={H - 6} className="fill-muted text-[10px]">
          {formatDate(points[0].game.date)}
        </text>
        <text x={W - pad.r} y={H - 6} textAnchor="end" className="fill-muted text-[10px]">
          {formatDate(points.at(-1)!.game.date)}
        </text>
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-lg border border-border bg-surface px-2 py-1 text-xs shadow-lg"
          style={{
            left: Math.min(Math.max(0, x(hover!) - 90), W - 190),
          }}
        >
          <div className="text-muted">
            {formatDate(h.game.date)} · {h.game.home ? 'H' : 'A'} · {h.game.compName}
          </div>
          <div>
            {h.game.opponent.name}{' '}
            <b className="tabular-nums">
              {h.game.gf}–{h.game.ga}
            </b>
          </div>
          <div className="tabular-nums">
            Last {Math.min(window, hover! + 1)}: <b>{fmt(h.v)}</b>
          </div>
        </div>
      )}
    </div>
  )
}
