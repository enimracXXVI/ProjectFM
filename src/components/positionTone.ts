/**
 * One colour per line of the pitch, from FM's position text ("D (R)", "AM (C)", "GK") or a
 * tactic's position code ("DCL", "DM", "AMR", "ST").
 */
const LINE: [RegExp, { pill: string; border: string }][] = [
  [/^GK/, { pill: 'bg-amber-400/15 text-amber-300', border: 'border-t-amber-400' }],
  [/^WB/, { pill: 'bg-teal-400/15 text-teal-300', border: 'border-t-teal-400' }],
  [/^DM/, { pill: 'bg-cyan-400/15 text-cyan-300', border: 'border-t-cyan-400' }],
  [/^D/, { pill: 'bg-sky-400/15 text-sky-300', border: 'border-t-sky-400' }],
  [/^AM/, { pill: 'bg-violet-400/15 text-violet-300', border: 'border-t-violet-400' }],
  [/^M/, { pill: 'bg-emerald-400/15 text-emerald-300', border: 'border-t-emerald-400' }],
  [/^ST/, { pill: 'bg-rose-400/15 text-rose-300', border: 'border-t-rose-400' }],
]

const NONE = { pill: 'bg-slate-400/10 text-slate-300', border: 'border-t-slate-500' }

export const positionTone = (position: string | null | undefined) =>
  (position && LINE.find(([re]) => re.test(position))?.[1]) || NONE
