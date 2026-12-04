import { clsx } from 'clsx'

/** Colour by line, from FM's position text ("D (R)", "AM (C)", "ST (C)", "GK"). */
const LINE: [RegExp, string][] = [
  [/^GK/, 'bg-amber-400/15 text-amber-300'],
  [/^WB/, 'bg-teal-400/15 text-teal-300'],
  [/^DM/, 'bg-cyan-400/15 text-cyan-300'],
  [/^D/, 'bg-sky-400/15 text-sky-300'],
  [/^AM/, 'bg-violet-400/15 text-violet-300'],
  [/^M/, 'bg-emerald-400/15 text-emerald-300'],
  [/^ST/, 'bg-rose-400/15 text-rose-300'],
]

/** A player's positions as small pills, one colour per line of the pitch. */
export function PositionPills({ text, className }: { text: string | null; className?: string }) {
  if (!text) return <span className="text-muted">–</span>
  // "D/WB/M (L)" style text stays as one pill; comma lists split
  const parts = text.split(/,\s*/).filter(Boolean)
  return (
    <span className={clsx('inline-flex flex-wrap gap-1', className)}>
      {parts.map((p) => (
        <span
          key={p}
          className={clsx(
            'rounded-md px-1.5 py-px text-[11px] font-semibold whitespace-nowrap',
            LINE.find(([re]) => re.test(p))?.[1] ?? 'bg-slate-400/10 text-slate-300',
          )}
        >
          {p}
        </span>
      ))}
    </span>
  )
}
