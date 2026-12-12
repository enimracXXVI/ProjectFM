/**
 * One colour per line of the pitch, from FM's position text ("D (R)", "AM (C)", "GK") or a
 * tactic's position code ("DCL", "DM", "AMR", "ST").
 */
// FM's own colours (its tactic screen's position boxes), white text on the fill as FM shows it.
// FM's wing-back colour is not checked yet: the defenders' colour for now.
const LINE: [RegExp, { pill: string; border: string }][] = [
  [/^GK/, { pill: 'bg-[#3c3c5a] text-white', border: 'border-t-[#3c3c5a]' }],
  [/^WB/, { pill: 'bg-[#02796f] text-white', border: 'border-t-[#02796f]' }],
  [/^DM/, { pill: 'bg-[#0d7741] text-white', border: 'border-t-[#0d7741]' }],
  [/^D/, { pill: 'bg-[#02796f] text-white', border: 'border-t-[#02796f]' }],
  [/^AM/, { pill: 'bg-[#5f1084] text-white', border: 'border-t-[#5f1084]' }],
  [/^M/, { pill: 'bg-[#08397d] text-white', border: 'border-t-[#08397d]' }],
  [/^ST/, { pill: 'bg-[#8d1363] text-white', border: 'border-t-[#8d1363]' }],
]

const NONE = { pill: 'bg-slate-400/10 text-slate-300', border: 'border-t-slate-500' }

export const positionTone = (position: string | null | undefined) =>
  (position && LINE.find(([re]) => re.test(position))?.[1]) || NONE
