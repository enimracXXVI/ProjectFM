import { useState, type ReactNode } from 'react'
import { CHART_BOX, ChartCard, ChartTip } from './ChartFrame'

interface RadarSeries {
  name: string
  color: string
  /** One value per axis (1–20); null when unknown. */
  values: (number | null)[]
}

const SIZE = 320
const C = SIZE / 2
const R = 110
const MAX = 20
const RINGS = [5, 10, 15, 20]
/** Room around the rings for the axis labels; the drawing stays square. */
const PAD = 50
const pct = (v: number) => ((v + PAD) / (SIZE + 2 * PAD)) * 100

const point = (i: number, n: number, v: number) => {
  const a = (Math.PI * 2 * i) / n - Math.PI / 2
  const r = (Math.max(0, Math.min(MAX, v)) / MAX) * R
  return [C + r * Math.cos(a), C + r * Math.sin(a)] as const
}

/**
 * Radar chart for 1–5 players on a 0–20 scale. Hovering (or tapping) an axis shows
 * every player's value for it.
 */
export function Radar({
  title,
  axes,
  series,
  action,
  info,
}: {
  title: ReactNode
  axes: string[]
  series: RadarSeries[]
  /** Shown at the top right (a picker for what the chart shows). */
  action?: ReactNode
  /** The explanation behind the (i). */
  info?: ReactNode
}) {
  const [active, setActive] = useState<number | null>(null)
  const n = axes.length
  if (n < 3)
    return (
      <ChartCard title={title} action={action} info={info}>
        <p className="text-sm text-muted">Not enough attributes to draw a chart.</p>
      </ChartCard>
    )

  const ring = (v: number) => axes.map((_, i) => point(i, n, v).join(',')).join(' ')

  return (
    <ChartCard
      title={title}
      action={action}
      info={info ?? "Hover or tap an attribute name to see every player's value."}
    >
      <div className={CHART_BOX}>
        <svg
          viewBox={`${-PAD} ${-PAD} ${SIZE + 2 * PAD} ${SIZE + 2 * PAD}`}
          className="size-full overflow-visible"
          role="img"
          aria-label={`${typeof title === 'string' ? title : 'Chart'}: ${series.map((s) => s.name).join(', ')}`}
          onPointerLeave={() => setActive(null)}
        >
          {/* Recessive grid */}
          {RINGS.map((v) => (
            <polygon
              key={v}
              points={ring(v)}
              fill="none"
              stroke="var(--color-border)"
              strokeWidth={1}
            />
          ))}
          {axes.map((_, i) => {
            const [x, y] = point(i, n, MAX)
            return (
              <line
                key={i}
                x1={C}
                y1={C}
                x2={x}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth={active === i ? 2 : 1}
              />
            )
          })}

          {series.map((s) => {
            const pts = s.values.map((v, i) => point(i, n, v ?? 0).join(',')).join(' ')
            return (
              <g key={s.name}>
                <polygon
                  points={pts}
                  fill={s.color}
                  fillOpacity={0.12}
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
                {s.values.map((v, i) => {
                  if (v === null) return null
                  const [x, y] = point(i, n, v)
                  return (
                    <circle
                      key={i}
                      cx={x}
                      cy={y}
                      r={active === i ? 5 : 3.5}
                      fill={s.color}
                      stroke="var(--color-surface)"
                      strokeWidth={2}
                    />
                  )
                })}
              </g>
            )
          })}

          {/* Axis labels double as hit targets */}
          {axes.map((label, i) => {
            const [x, y] = point(i, n, MAX + 3.2)
            const anchor = Math.abs(x - C) < 4 ? 'middle' : x > C ? 'start' : 'end'
            return (
              <g
                key={label}
                onPointerEnter={() => setActive(i)}
                onClick={() => setActive(active === i ? null : i)}
                className="cursor-pointer"
              >
                <path
                  d={`M${C},${C} L${point(i - 0.5, n, MAX + 6).join(',')} L${point(i + 0.5, n, MAX + 6).join(',')} Z`}
                  fill="transparent"
                />
                <text
                  x={x}
                  y={y}
                  textAnchor={anchor}
                  dominantBaseline="middle"
                  fontSize={11}
                  fill={active === i ? 'var(--color-text)' : 'var(--color-muted)'}
                  fontWeight={active === i ? 600 : 400}
                >
                  {label}
                </text>
              </g>
            )
          })}
        </svg>
        {active !== null && (
          <ChartTip x={pct(point(active, n, MAX + 3.2)[0])} y={pct(point(active, n, MAX + 3.2)[1])}>
            <p className="mb-1 font-semibold">{axes[active]}</p>
            {series.map((s) => (
              <p key={s.name} className="flex items-center gap-1.5">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-muted">{s.name}</span>
                <span className="font-semibold tabular-nums">
                  {s.values[active] === null ? '–' : Math.round(s.values[active]! * 10) / 10}
                </span>
              </p>
            ))}
          </ChartTip>
        )}
      </div>
    </ChartCard>
  )
}
