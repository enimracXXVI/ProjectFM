import { clsx } from 'clsx'
import { useState, type ReactNode } from 'react'
import { scoreTextColor } from '../lib/attributes'
import { formatMetric } from '../world/stats'
import { CHART_BOX, ChartCard, ChartTip } from './ChartFrame'
import type { PizzaMark, PizzaPart, PizzaSlice } from '../world/pizza'
import { versus, type Line, type Target } from '../world/benchmarks'

/** Benchmark lines on the slices: where they fall, their values, each figure's target. */
interface PizzaBench {
  marks: (PizzaMark | null)[]
  lines: (Line | null)[]
  targets: (Target | undefined)[]
  /** Where the lines come from (Mustermann or ProjectFM). */
  source: string
}

const AVG_COLOR = 'rgba(255,255,255,0.75)'
const ELITE_COLOR = '#fbbf24'

/** The tiers a slice is coloured by: below average, average to elite, elite and above. */
const TIER_COLORS = ['#94a3b8', '#34d399', '#fbbf24'] as const
/** Where a slice without benchmark lines puts average and elite (percentiles). */
const AVG_PCT = 50
const ELITE_PCT = 90

/** "+52%" in green, "−12%" in red. */
export function VersusText({ pct, against }: { pct: number; against: Target }) {
  return (
    <span
      className={clsx('tabular-nums', pct >= 0 ? 'text-emerald-400' : 'text-red-400')}
      title={`${pct >= 0 ? 'Above' : 'Below'} the ${against === 'elite' ? 'elite' : 'average'} line by ${Math.abs(pct)}%`}
    >
      {pct >= 0 ? '+' : '−'}
      {Math.abs(pct)}%
    </span>
  )
}

interface PizzaSeries {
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
/** Room around the slices for the labels; the drawing stays square (same scale as the radar). */
const PAD = 64
const pctOf = (v: number) => ((v + PAD) / (SIZE + 2 * PAD)) * 100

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
 * One player: filled by tier (below average, average to elite, elite). Several: the tiers
 * shaded behind, every player an arc across each slice in his colour. Tapping a slice shows every value.
 */
export function PizzaChart({
  title,
  action,
  slices,
  series,
  colors,
  note,
  stretch,
  bench,
}: {
  /** Left out when the profile picker is shown instead. */
  title?: ReactNode
  action?: ReactNode
  slices: PizzaSlice[]
  series: PizzaSeries[]
  /** Colour of each stat box. */
  colors: Record<string, string>
  /** The explanation behind the (i) (who the percentiles are against). */
  note?: ReactNode
  /** False in a side panel: only as tall as the chart. */
  stretch?: boolean
  /** Average and elite lines on each slice. */
  bench?: PizzaBench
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
  const info = (
    <>
      {note && <span className="mb-1 block">{note}</span>}
      Slice length is the percentile (0–100); the number in the middle is the average of them.
      Colours: grey below average, green from average to elite, gold elite (the benchmark lines
      where a slice has them, else the 50th and 90th percentile). Several players: each is an arc in
      his colour. Hover or tap a slice for the values.
      {bench && (
        <span className="mt-1 block">
          Lines across a slice: average (white, dashed) and elite (gold) from {bench.source}
          (Settings › Benchmarks).
        </span>
      )}
    </>
  )
  return (
    <ChartCard title={title} action={action} info={info} stretch={stretch}>
      {n < 3 ? (
        <p className="text-sm text-muted">This profile has too few figures for a pizza.</p>
      ) : (
        <>
          {/* my-auto: centred when the card is stretched taller than the chart */}
          <div className={clsx(CHART_BOX, 'my-auto')}>
            <svg
              viewBox={`${-PAD} ${-PAD} ${SIZE + 2 * PAD} ${SIZE + 2 * PAD}`}
              className="size-full overflow-visible select-none"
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
                // Average and elite on this slice: the benchmark lines, else the 50th and 90th
                const avg = bench?.marks[i]?.avg ?? AVG_PCT
                const elite = Math.max(bench?.marks[i]?.elite ?? ELITE_PCT, avg)
                const tiers = [
                  [0, avg],
                  [avg, elite],
                  [elite, 100],
                ] as const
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
                    {/* One player: the slice filled grey to average, green to elite, gold beyond.
                        Several: those tiers shaded faintly behind every player's arc */}
                    {tiers.map(([from, to], k) => {
                      const top = many ? to : Math.min(to, first ?? -1)
                      return top > from ? (
                        <path
                          key={k}
                          d={sector(radius(from), radius(top), a1, a2)}
                          fill={TIER_COLORS[k]}
                          fillOpacity={many ? 0.1 : active === null || active === i ? 0.85 : 0.45}
                        />
                      ) : null
                    })}
                    {/* Stat box band on the rim */}
                    <path d={sector(R + 3, R + 8, a1, a2)} fill={colour} />
                    {bench?.marks[i] && (
                      <>
                        <path
                          d={arc(radius(bench.marks[i]!.avg), a1, a2)}
                          fill="none"
                          stroke={AVG_COLOR}
                          strokeWidth={1.75}
                          strokeDasharray="3 2.5"
                        />
                        <path
                          d={arc(radius(bench.marks[i]!.elite), a1, a2)}
                          fill="none"
                          stroke={ELITE_COLOR}
                          strokeWidth={2.25}
                        />
                      </>
                    )}
                    {(many ? series : []).map((o) => {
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
            {shown !== null && (
              <ChartTip
                x={pctOf(polar(R, angles[shown][2])[0])}
                y={pctOf(polar(R, angles[shown][2])[1])}
              >
                <p className="mb-1 font-semibold">
                  {slices[shown].label}
                  {slices[shown].key.endsWith('/90') && ' per 90'}
                  {slices[shown].low && ' (lower is better)'}
                </p>
                {bench?.lines[shown] && (
                  <p className="mb-1 text-xs text-muted tabular-nums">
                    Average {formatMetric(slices[shown].key, bench.lines[shown]!.avg)} · Elite{' '}
                    {formatMetric(slices[shown].key, bench.lines[shown]!.elite)}
                    {bench.targets[shown] &&
                      ` · target: ${bench.targets[shown] === 'elite' ? 'elite' : 'above average'}`}
                  </p>
                )}
                {series.map((s) => (
                  <p key={s.name} className="flex items-center gap-2 tabular-nums">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="min-w-0 flex-1 truncate text-muted">{s.name}</span>
                    <span className="font-semibold">
                      {formatMetric(slices[shown].key, s.parts[shown]?.value ?? null)}
                    </span>
                    <span className="w-12 text-right text-muted">
                      {s.parts[shown]?.pct != null ? `${s.parts[shown].pct}th` : '–'}
                    </span>
                    {bench && (
                      <span className="w-12 text-right">
                        {(() => {
                          const v = versus(
                            s.parts[shown]?.value ?? null,
                            bench.lines[shown],
                            bench.targets[shown],
                            slices[shown].low,
                          )
                          return v ? <VersusText {...v} /> : '–'
                        })()}
                      </span>
                    )}
                  </p>
                ))}
              </ChartTip>
            )}
          </div>
          <div className="mt-1 text-sm">
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              {many &&
                series.map((s) => (
                  <span key={s.name} className="inline-flex items-center gap-1">
                    <span
                      className="inline-block h-1 w-3 rounded"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.name}
                    {s.score != null && ` (${s.score})`}
                  </span>
                ))}
              {TIER_COLORS.map((c, k) => (
                <span key={c} className="inline-flex items-center gap-1">
                  <span
                    className="size-2.5 rounded-sm"
                    style={{ backgroundColor: c, opacity: many ? 0.5 : 0.85 }}
                  />
                  {['Below average', 'Average to elite', 'Elite'][k]}
                </span>
              ))}
              {bench && bench.marks.some(Boolean) && (
                <>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="w-3 border-t-2 border-dashed"
                      style={{ borderColor: AVG_COLOR }}
                    />
                    Average
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-0.5 w-3 rounded" style={{ backgroundColor: ELITE_COLOR }} />
                    Elite
                  </span>
                </>
              )}
              {groups.map((g) => (
                <span key={g} className="inline-flex items-center gap-1">
                  <span
                    className="h-1.5 w-3 rounded-sm"
                    style={{ backgroundColor: colors[g] ?? '#94a3b8' }}
                  />
                  {g}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </ChartCard>
  )
}
