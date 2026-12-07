import type { PlayerRow } from '../data/db'
import type { RoleDef } from '../data/roles'
import { type Feet } from './analysis'
import { choose, fmPositions, playerChoices, type FmCodes, type FmInstruction } from './fm'
import { lineOf, type GameIdea, type Line } from './ideas'
import type { PositionCode, TacticSlot } from './types'
import { attr, DEF, WIDE, FRONT, LEFT, RIGHT } from './xi'

/** A rule of thumb that sets one player instruction from the player's attributes. */
interface PlayerRule {
  id: string
  instruction: string
  name: string
  about: string
  check: (
    p: PlayerRow,
    pos: PositionCode,
    feet: Feet,
    role: string | null,
  ) => { to: string; why: string } | null
}
export type { Feet }

const ATTACKING: PositionCode[] = ['MC', 'ML', 'MR', 'AML', 'AMC', 'AMR', 'ST']
const SHOOTERS: PositionCode[] = ['DM', ...ATTACKING]
/** Roles that cut inside, and roles that stay wide. */
const INSIDE_ROLES = ['if', 'iw', 'pw', 'ifb', 'iwb']
const WIDE_ROLES = ['w-ip', 'wm', 'wb-ip', 'awb', 'wfd', 'fb-ip']
export const a = (p: PlayerRow, n: string) => attr(p, n) ?? 0

export const PLAYER_RULES: PlayerRule[] = [
  {
    id: 'pi-shoot',
    instruction: 'Shooting',
    name: 'Shoot more with good long shots',
    about:
      'Midfielders and attackers with Long Shots 15+ and Finishing 12+: Shoot more often; with Long Shots 8 or less: Shoot less often. Never for defenders.',
    check: (p, pos) => {
      if (!SHOOTERS.includes(pos)) return null
      if (a(p, 'Long Shots') >= 15 && a(p, 'Finishing') >= 12)
        return {
          to: 'Shoot more often',
          why: `Long Shots ${a(p, 'Long Shots')}, Finishing ${a(p, 'Finishing')}.`,
        }
      if (ATTACKING.includes(pos) && pos !== 'ST' && a(p, 'Long Shots') <= 8)
        return { to: 'Shoot less often', why: `Long Shots ${a(p, 'Long Shots')}.` }
      return null
    },
  },
  {
    id: 'pi-dribble',
    instruction: 'Dribbling frequency',
    name: 'Dribble more with good dribblers',
    about:
      'Dribbling 15+ and Flair 13+: Dribble more (never for centre-backs). Midfielders and attackers with Dribbling 9 or less: Dribble less.',
    check: (p, pos) => {
      if (pos === 'DC') return null
      if (a(p, 'Dribbling') >= 15 && a(p, 'Flair') >= 13)
        return {
          to: 'Dribble more',
          why: `Dribbling ${a(p, 'Dribbling')}, Flair ${a(p, 'Flair')}.`,
        }
      if (ATTACKING.includes(pos) && a(p, 'Dribbling') <= 9)
        return { to: 'Dribble less', why: `Dribbling ${a(p, 'Dribbling')}.` }
      return null
    },
  },
  {
    id: 'pi-direction',
    instruction: 'Dribbling direction',
    name: 'Cut inside on the wrong foot, go wide on the right one',
    about:
      'Wide players with Dribbling 13+: cut inside when their stronger foot is the inside one, run wide when it is the outside one and Crossing is 14+. Never against the role: no cutting inside for a Winger or Wing-Back, no running wide for an Inside Forward or Inside Full-Back.',
    check: (p, pos, feet, role) => {
      const left = LEFT.includes(pos)
      if ((!left && !RIGHT.includes(pos)) || a(p, 'Dribbling') < 13) return null
      if (feet.left === null || feet.right === null || feet.left === feet.right) return null
      const inside = left ? feet.right > feet.left : feet.left > feet.right
      // The role decides first: no running wide for a role that cuts in, and the opposite
      if (inside && WIDE_ROLES.includes(role ?? '')) return null
      if (!inside && INSIDE_ROLES.includes(role ?? '')) return null
      if (inside)
        return {
          to: 'Cut inside with ball',
          why: `${left ? 'Right' : 'Left'}-footed on the ${left ? 'left' : 'right'}, Dribbling ${a(p, 'Dribbling')}.`,
        }
      if (a(p, 'Crossing') >= 14)
        return {
          to: 'Run wide with ball',
          why: `Stronger foot on the outside, Crossing ${a(p, 'Crossing')}.`,
        }
      return null
    },
  },
  {
    id: 'pi-risk',
    instruction: 'Passing risk',
    name: 'More risks for passers with vision',
    about:
      'Midfielders and attackers (and a Ball-Playing Centre-Back) with Vision and Passing 15+: Take more risks. Anyone with Vision or Decisions 9 or less: Take fewer risks.',
    check: (p, pos, _feet, role) => {
      const risky = !['DC', 'DL', 'DR', 'WBL', 'WBR'].includes(pos) || role === 'bcb'
      if (risky && a(p, 'Vision') >= 15 && a(p, 'Passing') >= 15)
        return {
          to: 'Take more risks',
          why: `Vision ${a(p, 'Vision')}, Passing ${a(p, 'Passing')}.`,
        }
      if (a(p, 'Vision') <= 9 || a(p, 'Decisions') <= 9)
        return {
          to: 'Take fewer risks',
          why: `Vision ${a(p, 'Vision')}, Decisions ${a(p, 'Decisions')}.`,
        }
      return null
    },
  },
  {
    id: 'pi-cross-from',
    instruction: 'Cross from',
    name: 'Cross from deep for good crossers without pace',
    about:
      'Crossing 15+ and Pace under 13: Cross from deep. Pace and Dribbling 15+: Cross from byline.',
    check: (p, pos) => {
      if (![...WIDE, 'DL', 'DR'].includes(pos)) return null
      if (a(p, 'Crossing') >= 15 && a(p, 'Pace') < 13)
        return { to: 'Cross from deep', why: `Crossing ${a(p, 'Crossing')}, Pace ${a(p, 'Pace')}.` }
      if (a(p, 'Pace') >= 15 && a(p, 'Dribbling') >= 15)
        return {
          to: 'Cross from byline',
          why: `Pace ${a(p, 'Pace')}, Dribbling ${a(p, 'Dribbling')}.`,
        }
      return null
    },
  },
  {
    id: 'pi-hold-up',
    instruction: 'Hold up ball',
    name: 'Hold up the ball with a strong striker',
    about: 'Strikers 15+ in Strength, Balance and First Touch: hold up the ball.',
    check: (p, pos) => {
      if (pos !== 'ST') return null
      const v = (a(p, 'Strength') + a(p, 'Balance') + a(p, 'First Touch')) / 3
      return v >= 15
        ? {
            to: 'Yes',
            why: `Strength ${a(p, 'Strength')}, Balance ${a(p, 'Balance')}, First Touch ${a(p, 'First Touch')}.`,
          }
        : null
    },
  },
  {
    id: 'pi-runs',
    instruction: 'Forward runs',
    name: 'Forward runs from the legs and the movement',
    about:
      'Off the Ball 15+ and Stamina 13+: Make more runs. Defenders and midfielders with Stamina 9 or less: Make fewer runs.',
    check: (p, pos) => {
      if (pos === 'GK') return null
      if (a(p, 'Off The Ball') >= 15 && a(p, 'Stamina') >= 13)
        return {
          to: 'Make more runs',
          why: `Off the Ball ${a(p, 'Off The Ball')}, Stamina ${a(p, 'Stamina')}.`,
        }
      if (!FRONT.includes(pos) && a(p, 'Stamina') <= 9)
        return { to: 'Make fewer runs', why: `Stamina ${a(p, 'Stamina')}.` }
      return null
    },
  },
  {
    id: 'pi-press',
    instruction: 'Trigger press',
    name: 'Press more with tireless players',
    about: 'Work Rate and Stamina 15+: press more often. Either 9 or less: press less often.',
    check: (p, pos) => {
      if (pos === 'GK') return null
      if (a(p, 'Work Rate') >= 15 && a(p, 'Stamina') >= 15)
        return {
          to: 'More often',
          why: `Work Rate ${a(p, 'Work Rate')}, Stamina ${a(p, 'Stamina')}.`,
        }
      if (a(p, 'Work Rate') <= 9 || a(p, 'Stamina') <= 9)
        return {
          to: 'Less often',
          why: `Work Rate ${a(p, 'Work Rate')}, Stamina ${a(p, 'Stamina')}.`,
        }
      return null
    },
  },
  {
    id: 'pi-tackle',
    instruction: 'Tackling',
    name: 'Tackle hard with good tacklers, ease off with poor ones',
    about:
      'Tackling 15+ and Aggression 13+: Tackle harder. Defenders and DMs with Tackling 9 or less: Ease off tackles.',
    check: (p, pos) => {
      if (pos === 'GK') return null
      if (a(p, 'Tackling') >= 15 && a(p, 'Aggression') >= 13)
        return {
          to: 'Tackle harder',
          why: `Tackling ${a(p, 'Tackling')}, Aggression ${a(p, 'Aggression')}.`,
        }
      if ([...DEF, 'DM'].includes(pos) && a(p, 'Tackling') <= 9)
        return { to: 'Ease off tackles', why: `Tackling ${a(p, 'Tackling')}.` }
      return null
    },
  },
  {
    id: 'pi-mark',
    instruction: 'Marking',
    name: 'Mark tighter with good markers',
    about: 'Marking 15+ and Concentration 13+: Mark tighter.',
    check: (p, pos) =>
      pos !== 'GK' && a(p, 'Marking') >= 15 && a(p, 'Concentration') >= 13
        ? {
            to: 'Mark tighter',
            why: `Marking ${a(p, 'Marking')}, Concentration ${a(p, 'Concentration')}.`,
          }
        : null,
  },
  {
    id: 'pi-box-depth',
    instruction: 'Attack box – depth',
    name: 'Run in behind or arrive late',
    about:
      'Where FM offers it: Off the Ball 15+ with Pace and Acceleration 14+: Attack defensive line. Midfielders with Off the Ball 13+, Stamina 13+ and Long Shots or Finishing 14+: Arrive from deep.',
    check: (p, pos) => {
      if (a(p, 'Off The Ball') >= 15 && (a(p, 'Pace') + a(p, 'Acceleration')) / 2 >= 14)
        return {
          to: 'Attack defensive line',
          why: `Off the Ball ${a(p, 'Off The Ball')}, Pace ${a(p, 'Pace')}, Acceleration ${a(p, 'Acceleration')}.`,
        }
      if (
        ['DM', 'MC', 'AMC'].includes(pos) &&
        a(p, 'Off The Ball') >= 13 &&
        a(p, 'Stamina') >= 13 &&
        Math.max(a(p, 'Long Shots'), a(p, 'Finishing')) >= 14
      )
        return {
          to: 'Arrive from deep',
          why: `Off the Ball ${a(p, 'Off The Ball')}, Stamina ${a(p, 'Stamina')}, Long Shots ${a(p, 'Long Shots')}, Finishing ${a(p, 'Finishing')}.`,
        }
      return null
    },
  },
  {
    id: 'pi-box-side',
    instruction: 'Attack box – side',
    name: 'Near post for the quick finisher, far post for the header',
    about:
      'Strikers where FM offers it: Heading and Jumping Reach 15+: Far post (crosses come over to him). Pace, Acceleration and Finishing 15+: Near post (first to the ball).',
    check: (p, pos) => {
      if (pos !== 'ST') return null
      if (Math.min(a(p, 'Heading'), a(p, 'Jumping Reach')) >= 15)
        return {
          to: 'Far post',
          why: `Heading ${a(p, 'Heading')}, Jumping Reach ${a(p, 'Jumping Reach')}.`,
        }
      if (Math.min(a(p, 'Pace'), a(p, 'Acceleration'), a(p, 'Finishing')) >= 15)
        return {
          to: 'Near post',
          why: `Pace ${a(p, 'Pace')}, Acceleration ${a(p, 'Acceleration')}, Finishing ${a(p, 'Finishing')}.`,
        }
      return null
    },
  },
]

interface PlayerSuggestion {
  slot: number
  rule: string
  player: string
  instruction: string
  phase: 'ip' | 'oop'
  to: string
  why: string
  code: number
}

/**
 * Player instructions the rules suggest, only where FM offers the option for the player's
 * role at his FM position (and the role does not force another).
 */
export function playerSuggestions(
  slots: TacticSlot[],
  squad: PlayerRow[],
  roles: RoleDef[],
  codes: FmCodes,
  defs: FmInstruction[],
  enabled: Record<string, boolean>,
  feet: (p: PlayerRow) => Feet,
  idea: GameIdea | null = null,
): PlayerSuggestion[] {
  const fm = { ip: fmPositions(slots, 'ip', codes), oop: fmPositions(slots, 'oop', codes) }
  const avoided = (instruction: string, option: string) =>
    !!idea?.avoid.some((x) => x.instruction === instruction && x.option === option)
  // The idea's own player instructions first, then the attribute rules
  const ideaRules: PlayerRule[] = (idea?.players ?? []).map((x, k) => ({
    id: `idea-${k}`,
    instruction: x.instruction,
    name: x.why,
    about: x.why,
    check: (_p, pos) =>
      x.lines.includes(lineOf(pos) as Line)
        ? { to: x.option, why: `${idea!.name}: ${x.why}` }
        : null,
  }))
  return slots.flatMap((s, i) => {
    const p = squad.find((x) => x.id === s.player)
    if (!p || !s.position) return []
    const done = new Set<string>()
    // Goalkeepers get no outfield instructions from attributes
    const rules = s.position === 'GK' ? [] : PLAYER_RULES.filter((r) => enabled[r.id] !== false)
    return [...ideaRules, ...rules].flatMap((r) => {
      const d = defs.find((x) => x.name === r.instruction)
      if (!d || done.has(d.name)) return []
      const phase = d.phase
      const pos = phase === 'ip' ? s.position! : (s.positionOop ?? s.position!)
      const roleId = (phase === 'ip' ? s.role : s.roleOop) ?? null
      const hit = r.check(p, pos, feet(p), roleId)
      if (!hit || avoided(d.name, hit.to)) return []
      const role = roles.find((x) => x.id === roleId) ?? null
      const { options, forced } = playerChoices(d, role, fm[phase][i])
      const option = options.find((o) => o.label === hit.to)
      if (forced || !option || !option.code) return []
      done.add(d.name)
      return [
        {
          slot: i,
          rule: r.id,
          player: p.name,
          instruction: d.name,
          phase,
          to: option.label,
          why: hit.why,
          code: option.code,
        },
      ]
    })
  })
}

/** Slots with the chosen player instructions set. */
export function applyPlayers(
  slots: TacticSlot[],
  picks: PlayerSuggestion[],
  defs: FmInstruction[],
) {
  return slots.map((s, i) =>
    picks
      .filter((x) => x.slot === i)
      .reduce((slot, x) => {
        const d = defs.find((y) => y.name === x.instruction)
        if (!d) return slot
        return x.phase === 'ip'
          ? { ...slot, pi: choose(d, slot.pi ?? [], x.code) }
          : { ...slot, piOop: choose(d, slot.piOop ?? [], x.code) }
      }, s),
  )
}
