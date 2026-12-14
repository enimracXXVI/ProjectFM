import { clsx } from 'clsx'
import { PITCH_SPOTS, pitchSpots, SPOT_POSITION } from '../lib/profile'

/** Colour of a position spot: green where he plays, then by his rating there. */
function spotClass(natural: boolean, r: number | undefined) {
  if (natural) return 'bg-emerald-400 text-emerald-950'
  if (r === undefined) return 'bg-emerald-900/70 text-emerald-200/70'
  if (r >= 15) return 'bg-lime-300 text-lime-950'
  if (r >= 10) return 'bg-amber-400 text-amber-950'
  return 'bg-emerald-900/70 text-emerald-200/70'
}

/** The pitch with every position and his rating there (1–20, when the import has them). */
export function SpotsPitch({
  data,
  spot,
  onSpot,
}: {
  data: { positions: string | null; ratings?: Record<string, number> }
  spot: string | null
  onSpot: (s: string) => void
}) {
  const listed = new Set(pitchSpots(data.positions))
  return (
    <div className="relative mx-auto aspect-[3/4] w-48 rounded-lg border border-emerald-800/70 bg-emerald-950/60">
      <span className="absolute inset-x-0 top-1/2 h-px bg-emerald-800/50" />
      <span className="absolute top-1/2 left-1/2 size-10 -translate-1/2 rounded-full border border-emerald-800/50" />
      <span className="absolute top-0 left-1/2 h-[9%] w-2/5 -translate-x-1/2 border-x border-b border-emerald-800/50" />
      <span className="absolute bottom-0 left-1/2 h-[9%] w-2/5 -translate-x-1/2 border-x border-t border-emerald-800/50" />
      {Object.entries(PITCH_SPOTS)
        // FM27 has no sweeper role: the spot only shows for a listed sweeper
        .filter(([s]) => s !== 'SW' || listed.has('SW'))
        .map(([s, [x, y]]) => {
          const r = data.ratings?.[s]
          return (
            <button
              key={s}
              type="button"
              aria-label={`Roles at ${SPOT_POSITION[s]}${r !== undefined ? `, rating ${r}` : ''}`}
              aria-pressed={spot === s}
              onClick={() => onSpot(s)}
              className="absolute flex -translate-1/2 flex-col items-center p-1"
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <span className="text-[8px] leading-none font-semibold text-emerald-200/80">{s}</span>
              <span
                className={clsx(
                  'mt-0.5 grid size-5 place-items-center rounded-full text-[10px] font-bold tabular-nums transition-transform hover:scale-125',
                  spotClass(listed.has(s), r),
                  spot === s && 'scale-125 ring-2 ring-white',
                )}
              >
                {r ?? ''}
              </span>
            </button>
          )
        })}
    </div>
  )
}
