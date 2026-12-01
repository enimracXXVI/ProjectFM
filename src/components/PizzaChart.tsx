import { clsx } from 'clsx'
import { useState, type ReactNode } from 'react'
import { scoreTextColor } from '../lib/attributes'
import { formatMetric } from '../world/stats'
import type { PizzaPart, PizzaSlice } from '../world/pizza'

export interface PizzaSeries {
  name: string
  color: string
  parts: PizzaPart[]
  score?: number | null
}

const SIZE = 360
const C = SIZE / 2
const R0 = 26
const R = 128
const GAP = 0.025

const polar = (r: number, a: number) => [C + r * Math.cos(a), C + r * Math.sin(a)] as const
const radius = (pct: number) => R0 + ((R - R0) * Math.max(0, Math.min(100, pct))) / 100

/** A ring sector from inner to outer radius between two angles. */
function sector(r1: number, r2: number, a1: number, a2: number) {
  const [x1, y1] = polar(r2, a1)
  const [x2, y2] = polar(r2, a2)
  const [x3, y3] = polar(r1, a2)
  const [x4, y4] = polar(r1, a1)
  const large = a2 - a1 > Math.PI ? 1 : 0
  return `M${x1},${y1} A${r2},${r2} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${r1},${r1} 0 ${large} 0 ${x4},${y4} Z`
}
function arc(r: number, a1: number, a2: number) {
  const [x1, y1] = polar(r, a1)
  const [x2, y2] = polar(r, a2)
  return `M${x1},${y1} A${r},${r} 0 0 1 ${x2},${y2}`
}

/**
 * Pizza chart: one slice per figure, its length the percentile (0–100) against the pool.
 * One player: slices in the colour of their stat box. Several: the first player filled, the
 * others as lines across each slice in their colour. Tapping a slice shows every value.
 */
export function PizzaChart({
  title,
  action,
  slices,
  series,
  colors,
  note,
}: {
  title: ReactNode
  action?: ReactNode
  slices: PizzaSlice[]
  series: PizzaSeries[]
  /** Colour of each stat box. */
  colors: Record<string, string>
  note?: ReactNode
}) {
  const [active, setActive] = useState<number | null>(null)
  const n = slices.length
  const many = series.length > 1
  const step = (Math.PI * 2) / Math.max(n, 1)
  const angles = slices.map((_, i) => {
    const a1 = -Math.PI / 2 + i * step + GAP
    const a2 = -Math.PI / 2 + (i + 1) * step - GAP
    return [a1, a2, (a1 + a2) / 2] as const
  })
  const groups = [...new Set(slices.map((s) => s.group))]
  const shown = active ?? null
  return (
    <figure className="flex h-full flex-col rounded-xl border border-border bg-surface p-3">
      <figcaption className="mb-1 flex min-h-10 flex-wrap items-center justify-between gap-2 text-sm font-semibold">
        <span className="min-w-0">{title}</span>
        {action}
      </figcaption>
      {n < 3 ? (
        <p className="text-sm text-muted">This profile has too few figures for a pizza.</p>
      ) : (
        <>
          <div className="mx-auto w-full max-w-[460px]">
            <svg
              viewBox={`-64 -10 ${SIZE + 128} ${SIZE + 20}`}
              className="w-full overflow-visible select-none"
              role="img"
              aria-label={`Pizza chart: ${series.map((s) => s.name).join(', ')}`}
              onPointerLeave={() => setActive(null)}
            >
              {/* Recessive rings at 25, 50, 75, 100 */}
              {[25, 50, 75, 100].map((p) => (
                <circle
                  key={p}
                  cx={C}
                  cy={C}
                  r={radius(p)}
                  fill="none"
                  stroke="var(--color-border)"
                  strokeDasharray={p === 100 ? undefined : '2 3'}
                />
              ))}
              {slices.map((s, i) => {
                const [a1, a2, mid] = angles[i]
                const colour = colors[s.group] ?? '#94a3b8'
                const first = series[0]?.parts[i]?.pct ?? null
                const [lx, ly] = polar(R + 18, mid)
                const cos = Math.cos(mid)
                const anchor = Math.abs(cos) < 0.25 ? 'middle' : cos > 0 ? 'start' : 'end'
                const words = s.label.split(' ')
                const lines =
                  s.label.length > 11 && words.length > 1
                    ? [
                        words.slice(0, Math.ceil(words.length / 2)).join(' '),
                        words.slice(Math.ceil(words.length / 2)).join(' '),
                      ]
                    : [s.label]
                return (
                  <g
                    key={s.key}
                    onPointerEnter={() => setActive(i)}
                    onClick={() => setActive(active === i ? null : i)}
                    className="cursor-pointer"
                  >
                    {/* Whole slice: hit area and faint background */}
                    <path d={sector(R0, R, a1, a2)} fill={colour} fillOpacity={0.08} />
                    {first !== null && (
                      <path
                        d={sector(R0, radius(first), a1, a2)}
                        fill={many ? series[0].color : colour}
                        fillOpacity={active === null || active === i ? 0.85 : 0.45}
                      />
                    )}
                    {/* Stat box band on the rim */}
                    <path d={sector(R + 3, R + 8, a1, a2)} fill={colour} />
                    {series.slice(1).map((o) => {
                      const pct = o.parts[i]?.pct
                      return pct == null ? null : (
                        <path
                          key={o.name}
                          d={arc(radius(pct), a1, a2)}
                          fill="none"
                          stroke={o.color}
                          strokeWidth={3.5}
                          strokeLinecap="round"
                        />
                      )
                    })}
                    {!many && first !== null && (
                      <text
                        x={polar(Math.max(radius(first) - 11, R0 + 10), mid)[0]}
                        y={polar(Math.max(radius(first) - 11, R0 + 10), mid)[1]}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-white text-[13px] font-bold"
                        style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.45)', strokeWidth: 2 }}
                      >
                        {first}
                      </text>
                    )}
                    <text
                      x={lx}
                      y={
                        ly -
                        (Math.sin(mid) > 0.3
                          ? -4
                          : Math.sin(mid) < -0.3
                            ? (lines.length - 1) * 13 + 4
                            : ((lines.length - 1) * 13) / 2)
                      }
                      textAnchor={anchor}
                      dominantBaseline="central"
                      className={clsx(
                        'text-[12.5px]',
                        active === i
                          ? 'fill-[var(--color-text)] font-semibold'
                          : 'fill-[var(--color-muted)]',
                      )}
                    >
                      {lines.map((l, k) => (
                        <tspan key={k} x={lx} dy={k ? 13 : 0}>
                          {l}
                        </tspan>
                      ))}
                    </text>
                  </g>
                )
              })}
              <circle
                cx={C}
                cy={C}
                r={R0 - 2}
                fill="var(--color-surface)"
                stroke="var(--color-border)"
              />
              {!many && series[0]?.score != null && (
                <text
                  x={C}
                  y={C}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={clsx('text-[15px] font-bold', scoreTextColor(series[0].score))}
                  fill="currentColor"
                >
                  {series[0].score}
                </text>
              )}
            </svg>
          </div>
          {/* The tapped slice: every player's value and percentile */}
          <div className="min-h-14 text-sm">
            {shown !== null ? (
              <div className="rounded-lg bg-surface-2 px-3 py-1.5">
                <div className="text-xs text-muted">
                  {slices[shown].label}
                  {slices[shown].key.endsWith('/90') && ' per 90'}
                  {slices[shown].low && ' (lower is better)'}
                </div>
                {series.map((s) => (
                  <div key={s.name} className="flex items-center gap-2 tabular-nums">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    <span>{formatMetric(slices[shown].key, s.parts[shown]?.value ?? null)}</span>
                    <span className="w-14 text-right text-xs text-muted">
                      {s.parts[shown]?.pct != null ? `${s.parts[shown].pct}th pct` : '–'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                {many &&
                  series.map((s, k) => (
                    <span key={s.name} className="inline-flex items-center gap-1">
                      <span
                        className={clsx(
                          'inline-block',
                          k ? 'h-1 w-3 rounded' : 'size-2.5 rounded-sm',
                        )}
                        style={{ backgroundColor: s.color }}
                      />
                      {s.name}
                      {s.score != null && ` (${s.score})`}
                    </span>
                  ))}
                {groups.map((g) => (
                  <span key={g} className="inline-flex items-center gap-1">
                    <span
                      className="h-1.5 w-3 rounded-sm"
                      style={{ backgroundColor: colors[g] ?? '#94a3b8' }}
                    />
                    {g}
                  </span>
                ))}
                <span>Tap a slice for the values.</span>
              </div>
            )}
          </div>
          {note && <p className="mt-1 text-xs text-muted">{note}</p>}
        </>
      )}
    </figure>
  )
}
