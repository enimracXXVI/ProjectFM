/**
 * One colour per line of the pitch, from FM's position text ("D (R)", "AM (C)", "GK") or a
 * tactic's position code ("DCL", "DM", "AMR", "ST"). Box and text colours come from Settings >
 * Colours (CSS variables --pos-<line>-bg / -fg); the defaults are FM's own (its tactic screen's
 * position boxes).
 */
export const POSITION_LINES = [
  ['gk', 'Goalkeeper', 'GK'],
  ['d', 'Defender', 'D (C)'],
  ['wb', 'Wing-back', 'WB (R)'],
  ['dm', 'Defensive midfielder', 'DM'],
  ['m', 'Midfielder', 'M (C)'],
  ['am', 'Attacking midfielder', 'AM (L)'],
  ['st', 'Striker', 'ST (C)'],
] as const

export type PositionLine = (typeof POSITION_LINES)[number][0]
export type PositionColors = Record<PositionLine, { box: string; text: string }>

// FM's wing-back colour is not checked yet: the defenders' colour
export const DEFAULT_POSITION_COLORS: PositionColors = {
  gk: { box: '#3c3c5a', text: '#ffffff' },
  d: { box: '#02796f', text: '#ffffff' },
  wb: { box: '#02796f', text: '#ffffff' },
  dm: { box: '#0d7741', text: '#ffffff' },
  m: { box: '#08397d', text: '#ffffff' },
  am: { box: '#5f1084', text: '#ffffff' },
  st: { box: '#8d1363', text: '#ffffff' },
}

/** The CSS variables for a set of colours (the page, or a preview). */
export function positionVars(c: PositionColors): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const [k] of POSITION_LINES) {
    vars[`--pos-${k}-bg`] = c[k]?.box || DEFAULT_POSITION_COLORS[k].box
    vars[`--pos-${k}-fg`] = c[k]?.text || DEFAULT_POSITION_COLORS[k].text
  }
  return vars
}

/** Applies the position colours to the page. */
export function applyPositionColors(c: PositionColors) {
  const root = document.documentElement.style
  for (const [k, v] of Object.entries(positionVars(c))) root.setProperty(k, v)
}

const LINE: [RegExp, { pill: string; border: string }][] = [
  [
    /^GK/,
    {
      pill: 'bg-[var(--pos-gk-bg)] text-[var(--pos-gk-fg)]',
      border: 'border-t-[var(--pos-gk-bg)]',
    },
  ],
  [
    /^WB/,
    {
      pill: 'bg-[var(--pos-wb-bg)] text-[var(--pos-wb-fg)]',
      border: 'border-t-[var(--pos-wb-bg)]',
    },
  ],
  [
    /^DM/,
    {
      pill: 'bg-[var(--pos-dm-bg)] text-[var(--pos-dm-fg)]',
      border: 'border-t-[var(--pos-dm-bg)]',
    },
  ],
  [
    /^D/,
    { pill: 'bg-[var(--pos-d-bg)] text-[var(--pos-d-fg)]', border: 'border-t-[var(--pos-d-bg)]' },
  ],
  [
    /^AM/,
    {
      pill: 'bg-[var(--pos-am-bg)] text-[var(--pos-am-fg)]',
      border: 'border-t-[var(--pos-am-bg)]',
    },
  ],
  [
    /^M/,
    { pill: 'bg-[var(--pos-m-bg)] text-[var(--pos-m-fg)]', border: 'border-t-[var(--pos-m-bg)]' },
  ],
  [
    /^ST/,
    {
      pill: 'bg-[var(--pos-st-bg)] text-[var(--pos-st-fg)]',
      border: 'border-t-[var(--pos-st-bg)]',
    },
  ],
]

const NONE = { pill: 'bg-slate-400/10 text-slate-300', border: 'border-t-slate-500' }

export const positionTone = (position: string | null | undefined) =>
  (position && LINE.find(([re]) => re.test(position))?.[1]) || NONE
