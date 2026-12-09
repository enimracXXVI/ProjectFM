import type { PlayerRow } from '../data/db'
import { choose, chosen, type FmInstruction } from './fm'
import type { PositionCode, TacticSlot } from './types'
import {
  SET_PIECES,
  attr,
  mean,
  r1,
  CB,
  FB,
  DEF,
  MID,
  WIDE,
  FRONT,
  OUTFIELD,
  LEFT,
  RIGHT,
  type XiContext,
  xiContext,
} from './xi'

/** A rule of thumb that sets one team instruction from the XI's attributes. */
interface TeamRule {
  id: string
  instruction: string
  name: string
  /** Shown in Settings: what the rule does and why. */
  about: string
  check: (c: XiContext) => { to: string; why: string } | null
}

/** Steps of a scale by the group's average. */
export const scale = (v: number, steps: [number, string][], below: string) =>
  steps.find(([min]) => v >= min)?.[1] ?? below

export const TEAM_RULES: TeamRule[] = [
  {
    id: 'line-height',
    instruction: 'Defensive line height',
    name: 'Line height from the centre-backs’ pace',
    about:
      'Centre-backs’ average Pace and Acceleration: 15+ Much higher, 13+ Higher, 11+ Standard, 9+ Lower, below Much lower. Slow defenders get run in behind a high line.',
    check: (c) => {
      const v = mean(c.at(CB), ['Pace', 'Acceleration'])
      if (v === null) return null
      return {
        to: scale(
          v,
          [
            [15, 'Much higher'],
            [13, 'Higher'],
            [11, 'Standard'],
            [9, 'Lower'],
          ],
          'Much lower',
        ),
        why: `Centre-backs average ${r1(v)} in Pace and Acceleration.`,
      }
    },
  },
  {
    id: 'line-behaviour',
    instruction: 'Defensive line behaviour',
    name: 'Step up or drop off from the centre-backs’ pace and reading of the game',
    about:
      'Centre-backs under 11 in Pace and Acceleration but 13+ in Anticipation and Positioning drop off rather than step up; 14+ in pace and reading the game, they step up.',
    check: (c) => {
      const pace = mean(c.at(CB), ['Pace', 'Acceleration'])
      const read = mean(c.at(CB), ['Anticipation', 'Positioning'])
      if (pace === null || read === null) return null
      if (pace < 11 && read >= 13)
        return {
          to: 'Drop off more',
          why: `Centre-backs: pace ${r1(pace)}, reading the game ${r1(read)}.`,
        }
      if (pace >= 14 && read >= 14)
        return {
          to: 'Step up more',
          why: `Centre-backs: pace ${r1(pace)}, reading the game ${r1(read)}.`,
        }
      return null
    },
  },
  {
    id: 'engagement',
    instruction: 'Line of engagement',
    name: 'Where to engage from the front players’ legs',
    about:
      'Attackers and midfielders’ average Work Rate, Stamina and Pace: 14+ High press, under 11 Low block, otherwise Mid block.',
    check: (c) => {
      const v = mean(c.at([...FRONT, ...MID, 'ML', 'MR']), ['Work Rate', 'Stamina', 'Pace'])
      if (v === null) return null
      return {
        to: v >= 14 ? 'High press' : v < 11 ? 'Low block' : 'Mid block',
        why: `Attackers and midfielders average ${r1(v)} in Work Rate, Stamina and Pace.`,
      }
    },
  },
  {
    id: 'press',
    instruction: 'Trigger press',
    name: 'Press as much as the XI can run',
    about:
      'Outfield average Work Rate, Stamina, Aggression and Teamwork: 15+ Much more often, 13+ More often, 10.5+ Standard, below Less often.',
    check: (c) => {
      const v = mean(c.at(OUTFIELD), ['Work Rate', 'Stamina', 'Aggression', 'Team Work'])
      if (v === null) return null
      return {
        to: scale(
          v,
          [
            [15, 'Much more often'],
            [13, 'More often'],
            [10.5, 'Standard'],
          ],
          'Less often',
        ),
        why: `Outfield players average ${r1(v)} in Work Rate, Stamina, Aggression and Teamwork.`,
      }
    },
  },
  {
    id: 'def-transition',
    instruction: 'Defensive transition',
    name: 'Counter-press or regroup',
    about:
      'Outfield average Work Rate, Anticipation and Stamina: 14+ Counter-press when the ball is lost, under 11 Regroup.',
    check: (c) => {
      const v = mean(c.at(OUTFIELD), ['Work Rate', 'Anticipation', 'Stamina'])
      if (v === null || (v < 14 && v >= 11)) return null
      return {
        to: v >= 14 ? 'Counter-press' : 'Regroup',
        why: `Outfield players average ${r1(v)} in Work Rate, Anticipation and Stamina.`,
      }
    },
  },
  {
    id: 'tackling',
    instruction: 'Tackling',
    name: 'Tackling from the defenders’ tackling',
    about:
      'Defenders and defensive midfielders: 14+ in Tackling, Bravery and Aggression get stuck in; under 10 in Tackling stay on their feet.',
    check: (c) => {
      const g = c.at([...DEF, 'DM'])
      const hard = mean(g, ['Tackling', 'Bravery', 'Aggression'])
      const tack = mean(g, ['Tackling'])
      if (hard === null || tack === null) return null
      if (hard >= 14)
        return {
          to: 'Get stuck in',
          why: `Defenders average ${r1(hard)} in Tackling, Bravery and Aggression.`,
        }
      if (tack < 10)
        return { to: 'Stay on feet', why: `Defenders average ${r1(tack)} in Tackling.` }
      return null
    },
  },
  {
    id: 'build-up',
    instruction: 'Build-up strategy',
    name: 'Build-up from the defenders’ technique',
    about:
      'Defenders and DMs’ average Passing, Composure, First Touch and Technique: 14+ Play through the press, under 10.5 Bypass the press.',
    check: (c) => {
      const v = mean(c.at([...DEF, 'DM']), ['Passing', 'Composure', 'First Touch', 'Technique'])
      if (v === null || (v < 14 && v >= 10.5)) return null
      return {
        to: v >= 14 ? 'Play through the press' : 'Bypass the press',
        why: `Defenders and DMs average ${r1(v)} in Passing, Composure, First Touch and Technique.`,
      }
    },
  },
  {
    id: 'directness',
    instruction: 'Passing directness',
    name: 'Short or direct from the midfield and the striker',
    about:
      'Central midfielders’ Passing, Vision, Technique and Decisions: 15+ Shorter passes, under 11 More direct passes; also More direct when a striker is 15+ in Heading, Jumping Reach and Strength and the midfield is under 13.',
    check: (c) => {
      const mid = mean(c.at(MID), ['Passing', 'Vision', 'Technique', 'Decisions'])
      if (mid === null) return null
      if (mid >= 15)
        return {
          to: 'Shorter passes',
          why: `Central midfield averages ${r1(mid)} in Passing, Vision, Technique and Decisions.`,
        }
      const air = Math.max(
        0,
        ...c.at(['ST']).map((p) => mean([p], ['Heading', 'Jumping Reach', 'Strength']) ?? 0),
      )
      if (mid < 11 || (air >= 15 && mid < 13))
        return {
          to: 'More direct passes',
          why: `Central midfield averages ${r1(mid)} in passing and vision${air >= 15 ? `; a striker averages ${r1(air)} in the air and Strength` : ''}.`,
        }
      return null
    },
  },
  {
    id: 'tempo',
    instruction: 'Tempo',
    name: 'Tempo from the team’s speed of thought',
    about:
      'Outfield average Decisions, Anticipation, First Touch and Technique: 14.5+ Higher, under 10.5 Lower.',
    check: (c) => {
      const v = mean(c.at(OUTFIELD), ['Decisions', 'Anticipation', 'First Touch', 'Technique'])
      if (v === null || (v < 14.5 && v >= 10.5)) return null
      return {
        to: v >= 14.5 ? 'Higher' : 'Lower',
        why: `Outfield players average ${r1(v)} in Decisions, Anticipation, First Touch and Technique.`,
      }
    },
  },
  {
    id: 'width',
    instruction: 'Attacking width',
    name: 'Width from the wide players',
    about:
      'No wide players in possession: Narrower. Wide players averaging 14+ in Pace, Dribbling and Crossing: Wider.',
    check: (c) => {
      const wide = c.at(WIDE)
      if (!wide.length) return { to: 'Narrower', why: 'No wide players in possession.' }
      const v = mean(wide, ['Pace', 'Dribbling', 'Crossing'])
      if (v === null || v < 14) return null
      return { to: 'Wider', why: `Wide players average ${r1(v)} in Pace, Dribbling and Crossing.` }
    },
  },
  {
    id: 'counter',
    instruction: 'Attacking transition',
    name: 'Counter with quick forwards',
    about:
      'Attackers averaging 15+ in Pace and Acceleration: Counter-attack when the ball is won. Slow attackers (under 11) with a passing midfield (14+): Hold shape.',
    check: (c) => {
      const pace = mean(c.at(FRONT), ['Pace', 'Acceleration'])
      if (pace === null) return null
      if (pace >= 15)
        return {
          to: 'Counter-attack',
          why: `Attackers average ${r1(pace)} in Pace and Acceleration.`,
        }
      const mid = mean(c.at(MID), ['Passing', 'Vision'])
      if (pace < 11 && mid !== null && mid >= 14)
        return {
          to: 'Hold shape',
          why: `Attackers average ${r1(pace)} in pace; midfield ${r1(mid)} in Passing and Vision.`,
        }
      return null
    },
  },
  {
    id: 'freedom',
    instruction: 'Creative freedom',
    name: 'Freedom for a creative XI',
    about:
      'XI average Flair, Vision and Decisions: 14+ Be more expressive, under 10 Be more disciplined.',
    check: (c) => {
      const v = mean(c.at(OUTFIELD), ['Flair', 'Vision', 'Decisions'])
      if (v === null || (v < 14 && v >= 10)) return null
      return {
        to: v >= 14 ? 'Be more expressive' : 'Be more disciplined',
        why: `Outfield players average ${r1(v)} in Flair, Vision and Decisions.`,
      }
    },
  },
  {
    id: 'reception',
    instruction: 'Pass reception',
    name: 'Into space for quick forwards, to feet for technical ones',
    about:
      'Attackers 15+ in Pace and Acceleration: Pass into space. Attackers under 13 in pace but 15+ in First Touch and Technique: Pass to feet.',
    check: (c) => {
      const f = c.at(FRONT)
      const pace = mean(f, ['Pace', 'Acceleration'])
      const touch = mean(f, ['First Touch', 'Technique'])
      if (pace === null || touch === null) return null
      if (pace >= 15)
        return {
          to: 'Pass into space',
          why: `Attackers average ${r1(pace)} in Pace and Acceleration.`,
        }
      if (pace < 13 && touch >= 15)
        return {
          to: 'Pass to feet',
          why: `Attackers: pace ${r1(pace)}, First Touch and Technique ${r1(touch)}.`,
        }
      return null
    },
  },
  {
    id: 'crossing',
    instruction: 'Crossing style',
    name: 'Crosses for the striker you have',
    about:
      'A striker 15+ in Heading and Jumping Reach: Floated crosses. Strikers under 11 in Heading: Low crosses. Otherwise, wide players 15+ in Crossing: Whipped crosses.',
    check: (c) => {
      const st = c.at(['ST'])
      if (!st.length) return null
      const air = Math.max(
        ...st.map((p) => Math.min(attr(p, 'Heading') ?? 0, attr(p, 'Jumping Reach') ?? 0)),
      )
      if (air >= 15)
        return { to: 'Floated crosses', why: `A striker has ${air}+ in Heading and Jumping Reach.` }
      const head = Math.max(...st.map((p) => attr(p, 'Heading') ?? 0))
      if (head < 11) return { to: 'Low crosses', why: `The strikers’ best Heading is ${head}.` }
      const cross = mean(c.at([...WIDE, 'DL', 'DR']), ['Crossing'])
      if (cross !== null && cross >= 15)
        return { to: 'Whipped crosses', why: `Wide players average ${r1(cross)} in Crossing.` }
      return null
    },
  },
  {
    id: 'patience',
    instruction: 'Patience',
    name: 'Early crosses for a target, work it in otherwise',
    about:
      'A striker 15+ in Heading and Jumping Reach and wide players 14+ in Crossing: Hit early crosses. No striker over 11 in Heading and a technical midfield (14+ in Passing and Technique): Work ball into box.',
    check: (c) => {
      const st = c.at(['ST'])
      const air = Math.max(
        0,
        ...st.map((p) => Math.min(attr(p, 'Heading') ?? 0, attr(p, 'Jumping Reach') ?? 0)),
      )
      const cross = mean(c.at([...WIDE, 'DL', 'DR']), ['Crossing'])
      if (air >= 15 && cross !== null && cross >= 14)
        return {
          to: 'Hit early crosses',
          why: `Striker ${air}+ in the air; wide players ${r1(cross)} in Crossing.`,
        }
      const head = Math.max(0, ...st.map((p) => attr(p, 'Heading') ?? 0))
      const mid = mean(c.at(MID), ['Passing', 'Technique'])
      if (head <= 11 && mid !== null && mid >= 14)
        return {
          to: 'Work ball into box',
          why: `Best striker Heading ${head}; midfield ${r1(mid)} in Passing and Technique.`,
        }
      return null
    },
  },
  {
    id: 'dribbling',
    instruction: 'Dribbling',
    name: 'Dribble with good dribblers',
    about: 'Attackers 15+ in Dribbling and Flair: Encourage. Under 10: Discourage.',
    check: (c) => {
      const v = mean(c.at(FRONT), ['Dribbling', 'Flair'])
      if (v === null || (v < 15 && v >= 10)) return null
      return {
        to: v >= 15 ? 'Encourage' : 'Discourage',
        why: `Attackers average ${r1(v)} in Dribbling and Flair.`,
      }
    },
  },
  {
    id: 'long-shots',
    instruction: 'Shots from distance',
    name: 'Shoot from distance with good long-range shooters',
    about:
      'Two or more midfielders or attackers with 15+ Long Shots: Encourage. None over 11: Discourage.',
    check: (c) => {
      const g = c.at([...MID, ...FRONT, 'ML', 'MR'])
      if (!g.length) return null
      const n = g.filter((p) => (attr(p, 'Long Shots') ?? 0) >= 15).length
      if (n >= 2)
        return { to: 'Encourage', why: `${n} players in the XI have Long Shots 15 or more.` }
      const best = Math.max(...g.map((p) => attr(p, 'Long Shots') ?? 0))
      if (best <= 11)
        return { to: 'Discourage', why: `The best Long Shots in midfield and attack is ${best}.` }
      return null
    },
  },
  {
    id: 'overlap',
    instruction: 'Overlap',
    name: 'Overlap with attacking full-backs',
    about:
      'A full-back or wing-back 14+ in Crossing, Off the Ball and Stamina overlaps on his flank (both flanks when both are).',
    check: (c) => {
      const good = (side: PositionCode[]) => {
        const v = mean(c.at(side.filter((p) => FB.includes(p))), [
          'Crossing',
          'Off The Ball',
          'Stamina',
        ])
        return v !== null && v >= 14 ? v : null
      }
      const l = good(LEFT)
      const r = good(RIGHT)
      if (l && r)
        return {
          to: 'Overlap both flanks',
          why: `Full-backs: left ${r1(l)}, right ${r1(r)} in Crossing, Off the Ball and Stamina.`,
        }
      if (l)
        return {
          to: 'Overlap left',
          why: `Left full-back ${r1(l)} in Crossing, Off the Ball and Stamina.`,
        }
      if (r)
        return {
          to: 'Overlap right',
          why: `Right full-back ${r1(r)} in Crossing, Off the Ball and Stamina.`,
        }
      return null
    },
  },
  {
    id: 'progress',
    instruction: 'Progress through',
    name: 'Attack through the stronger side',
    about:
      'Compares the left and right flank (Pace, Dribbling, Crossing of the players there) with the centre (Passing, Vision, Dribbling of central midfield and attack): goes through the one at least 1.5 better than the others.',
    check: (c) => {
      const flank = (side: PositionCode[]) => mean(c.at(side), ['Pace', 'Dribbling', 'Crossing'])
      const l = flank(LEFT)
      const r = flank(RIGHT)
      const m = mean(c.at([...MID, 'ST']), ['Passing', 'Vision', 'Dribbling'])
      const all: [string, number | null][] = [
        ['Left flank', l],
        ['Right flank', r],
        ['Centre', m],
      ]
      const known = all
        .filter((x): x is [string, number] => x[1] !== null)
        .sort((a, b) => b[1] - a[1])
      if (known.length < 2 || known[0][1] - known[1][1] < 1.5) return null
      return {
        to: known[0][0],
        why: known.map(([n, v]) => `${n.toLowerCase()} ${r1(v)}`).join(', ') + '.',
      }
    },
  },
  {
    id: 'cross-engagement',
    instruction: 'Cross engagement',
    name: 'Invite crosses with tall centre-backs',
    about:
      'Centre-backs 15+ in Heading and Jumping Reach: Invite crosses. Under 11.5: Stop crosses.',
    check: (c) => {
      const v = mean(c.at(CB), ['Heading', 'Jumping Reach'])
      if (v === null || (v < 15 && v >= 11.5)) return null
      return {
        to: v >= 15 ? 'Invite crosses' : 'Stop crosses',
        why: `Centre-backs average ${r1(v)} in Heading and Jumping Reach.`,
      }
    },
  },
  {
    id: 'goal-kicks',
    instruction: 'Goal kicks',
    name: 'Goal kicks from the goalkeeper and the build-up',
    about:
      'Goalkeeper 14+ in Passing with defenders 13+ in Passing and Composure: Shorter passes. Goalkeeper 15+ in Kicking with a striker 15+ in the air: Long passing.',
    check: (c) => {
      const gk = c.at(['GK'])[0]
      if (!gk) return null
      const defs = mean(c.at(DEF), ['Passing', 'Composure'])
      if ((attr(gk, 'Passing') ?? 0) >= 14 && defs !== null && defs >= 13)
        return {
          to: 'Shorter passes',
          why: `Goalkeeper Passing ${attr(gk, 'Passing')}; defenders ${r1(defs)} in Passing and Composure.`,
        }
      const air = Math.max(
        0,
        ...c
          .at(['ST'])
          .map((p) => Math.min(attr(p, 'Heading') ?? 0, attr(p, 'Jumping Reach') ?? 0)),
      )
      if ((attr(gk, 'Kicking') ?? 0) >= 15 && air >= 15)
        return {
          to: 'Long passing',
          why: `Goalkeeper Kicking ${attr(gk, 'Kicking')}; striker ${air}+ in the air.`,
        }
      return null
    },
  },
  {
    id: 'set-pieces',
    instruction: 'Play for set pieces',
    name: 'Play for set pieces with a taker and targets',
    about:
      'A taker 15+ in Corners or Free Kick Taking and two or more players 15+ in Heading and Jumping Reach: Play for set pieces.',
    check: (c) => {
      const all = c.xi.map((x) => x.p)
      const taker = Math.max(0, ...all.flatMap((p) => SET_PIECES.map((a) => attr(p, a) ?? 0)))
      const targets = all.filter(
        (p) => Math.min(attr(p, 'Heading') ?? 0, attr(p, 'Jumping Reach') ?? 0) >= 15,
      ).length
      if (taker < 15 || targets < 2) return null
      return {
        to: 'Play for set pieces',
        why: `Best set-piece taker ${taker}; ${targets} players 15+ in the air.`,
      }
    },
  },
]

interface TeamSuggestion {
  rule: string
  name: string
  instruction: string
  from: string
  to: string
  why: string
  code: number
}

/** Team instructions the rules suggest for this XI (only those that change something). */
export function teamSuggestions(
  slots: TacticSlot[],
  squad: PlayerRow[],
  base: number[],
  defs: FmInstruction[],
  enabled: Record<string, boolean>,
): TeamSuggestion[] {
  const c = xiContext(slots, squad)
  return TEAM_RULES.filter((r) => enabled[r.id] !== false).flatMap((r) => {
    const d = defs.find((x) => x.name === r.instruction)
    const hit = d && r.check(c)
    const option = hit && d.options.find((o) => o.label === hit.to)
    if (!d || !hit || !option) return []
    const from = chosen(d, base)?.label ?? d.options.find((o) => o.code === 0)?.label ?? '?'
    if (from === option.label) return []
    return [
      {
        rule: r.id,
        name: r.name,
        instruction: d.name,
        from,
        to: option.label,
        why: hit.why,
        code: option.code,
      },
    ]
  })
}

/** Team instruction codes with the chosen suggestions applied. */
export function applyTeam(base: number[], picks: TeamSuggestion[], defs: FmInstruction[]) {
  return picks.reduce((codes, s) => {
    const d = defs.find((x) => x.name === s.instruction)
    return d ? choose(d, codes, s.code) : codes
  }, base)
}

/* ------------------------------------------------------------------ player instructions */
