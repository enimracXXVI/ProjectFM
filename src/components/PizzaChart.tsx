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

/** The zones of every slice: below average, average (to elite), elite. */
const TIER_COLORS = ['#64748b', '#10b981', '#f59e0b'] as const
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

/**
 * A slice label on one line, or two as even as can be; a word of 1–2 characters ("%", "xG")
 * stays with the word before it, never alone on a line.
 */
export function labelLines(label: string): string[] {
  const words: string[] = []
  for (const w of label.split(' '))
    if (w.length <= 2 && words.length) words[words.length - 1] += ' ' + w
    else words.push(w)
  if (label.length <= 11 || words.length < 2) return [label]
  let best = 1
  for (let i = 1; i < words.length; i++) {
    const worst = (k: number) =>
      Math.max(words.slice(0, k).join(' ').length, words.slice(k).join(' ').length)
    if (worst(i) < worst(best)) best = i
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')]
}

/** Percentile points within which players' arcs would sit on top of each other. */
const CLOSE = 3
const LANE_GAP = 0.03

/**
 * Player k's lane on slice i and how many lanes: players whose percentiles chain within CLOSE
 * of each other split the slice's width (in series order); anyone else has it whole.
 */
function laneOf(series: PizzaSeries[], i: number, k: number): [number, number] {
  const me = series[k].parts[i]?.pct
  if (me == null) return [0, 1]
  const known = series
    .map((o, j) => [o.parts[i]?.pct, j] as const)
    .filter((x): x is readonly [number, number] => x[0] != null)
    .sort((a, b) => a[0] - b[0])
  // The chain of close values around this player
  let lo = known.findIndex(([, j]) => j === k)
  let hi = lo
  while (lo > 0 && known[lo][0] - known[lo - 1][0] <= CLOSE) lo--
  while (hi < known.length - 1 && known[hi + 1][0] - known[hi][0] <= CLOSE) hi++
  const members = known
    .slice(lo, hi + 1)
    .map(([, j]) => j)
    .sort((a, b) => a - b)
  return [members.indexOf(k), members.length]
}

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
 * Pizza chart: one slice per figure, each split into three zones (below average, average,
 * elite) at the benchmark lines. Every player is an arc across each slice at his percentile,
 * in his colour. Tapping a slice shows every value.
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
  const groups = [...new Set(slices.map((s) => s.group))]
  // Slices of one stat box side by side (the profile's order within a box)
  const order = groups.flatMap((g) => slices.flatMap((s, i) => (s.group === g ? [i] : [])))
  const angles: (readonly [number, number, number])[] = []
  order.forEach((i, at) => {
    const a1 = -Math.PI / 2 + at * step + GAP
    const a2 = -Math.PI / 2 + (at + 1) * step - GAP
    angles[i] = [a1, a2, (a1 + a2) / 2] as const
  })
  const shown = active ?? null
  const info = (
    <>
      {note && <span className="mb-1 block">{note}</span>}
      Each player is an arc across every slice at his percentile (0–100); players within {CLOSE} of
      each other share the slice side by side. The number in the middle is the average of them, each
      weighed by minutes (few minutes: pulled toward the regulars' average). The square by each
      label is its stat box. Zones: grey below average, green average, gold elite
      {bench
        ? ` (lines from ${bench.source}, Settings › Benchmarks`
        : ' (the 50th and 90th percentile'}
      {bench ? '; else the 50th and 90th percentile).' : ').'} Hover or tap a slice for the values.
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
              {order.map((i) => {
                const s = slices[i]
                const [a1, a2, mid] = angles[i]
                const colour = colors[s.group] ?? '#94a3b8'
                const first = series[0]?.parts[i]?.pct ?? null
                const lit = active === null || active === i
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
                const lines = labelLines(s.label)
                return (
                  <g
                    key={s.key}
                    onPointerEnter={() => setActive(i)}
                    onClick={() => setActive(active === i ? null : i)}
                    className="cursor-pointer"
                  >
                    {/* Whole slice: hit area and faint background */}
                    <path d={sector(R0, R, a1, a2)} fill={colour} fillOpacity={0.08} />
                    {/* The three zones, the whole slice, solid; the slices not hovered darker */}
                    <g style={lit ? undefined : { filter: 'brightness(0.55)' }}>
                      {tiers.map(([from, to], k) =>
                        to > from ? (
                          <path
                            key={k}
                            d={sector(radius(from), radius(to), a1, a2)}
                            fill={TIER_COLORS[k]}
                          />
                        ) : null,
                      )}
                    </g>
                    {/* 25, 50, 75 over the zones */}
                    {[25, 50, 75].map((p) => (
                      <path
                        key={p}
                        d={arc(radius(p), a1, a2)}
                        fill="none"
                        stroke="rgba(15,23,42,0.45)"
                        strokeDasharray="2 3"
                      />
                    ))}
                    {/* Players within CLOSE of each other share the slice's width, side by side */}
                    {series.map((o, k) => {
                      const pct = o.parts[i]?.pct
                      if (pct == null) return null
                      const [lane, lanes] = laneOf(series, i, k)
                      const w = (a2 - a1) / lanes
                      const d = arc(
                        radius(pct),
                        a1 + lane * w + (lanes > 1 && lane ? LANE_GAP / 2 : 0),
                        a1 + (lane + 1) * w - (lanes > 1 && lane < lanes - 1 ? LANE_GAP / 2 : 0),
                      )
                      return (
                        <g key={o.name}>
                          <path
                            d={d}
                            fill="none"
                            stroke="rgba(2,6,23,0.85)"
                            strokeWidth={7}
                            strokeLinecap="round"
                          />
                          <path
                            d={d}
                            fill="none"
                            stroke={o.color}
                            strokeWidth={3.5}
                            strokeLinecap="round"
                          />
                        </g>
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
                          {k === 0 && <tspan fill={colour}>■ </tspan>}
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
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-muted">
                      {s.name}
                    </span>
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
              {series.map((s) => (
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
                  <span className="size-2.5 rounded-sm" style={{ backgroundColor: c }} />
                  {['Below average', 'Average', 'Elite'][k]}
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
            </div>
          </div>
        </>
      )}
    </ChartCard>
  )
}
