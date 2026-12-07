/**
 * Tactic builder: builds tactics around the squad instead of picking one of FM's templates.
 *
 * 1. Shapes: every common formation and every shape FM27's template tactics use (in and out
 *    of possession), each filled with the squad.
 * 2. For each shape, the XI and roles that give the best role fit: each player gets the role
 *    he scores best in at his position (roles FM offers there, FM27 data), then roles are
 *    changed where FM would warn about the combination (FM27's role warnings), losing as
 *    little fit as possible.
 * 3. Team and player instructions from the players' attributes. These are rules of thumb
 *    (general tactical knowledge, not FM27 data): each says why and can be switched off in
 *    Settings > Tactic assistant. Player instructions are only set where FM offers them for
 *    the role at that position (FM27 data).
 */
import type { PlayerRow } from '../data/db'
import type { RoleDef } from '../data/roles'
import { roleScore, type RoleWeights } from '../lib/roleFit'
import { assign, footSides, playsPosition, type Feet } from './analysis'
import { fmPositions, rolesAt, shapeOf, type FmCodes } from './fm'
import { FORMATIONS, POSITION_TEXT, formationLabel } from './positions'
import type { TacticalStyle } from './styles'
import { lineOf, needValue, ROLE_LINKS, type GameIdea } from './ideas'
import { FM_TEMPLATES, templateTactic } from './templates'
import type { PositionCode, TacticSlot } from './types'
import { roleWarnings, type RoleWarning } from './warnings'

export interface BuildContext {
  squad: PlayerRow[]
  roles: RoleDef[]
  weights: RoleWeights
  codes: FmCodes
  warnings: RoleWarning[]
  /** The game idea: its roles get a bonus, its needs weigh in picking players. */
  idea?: GameIdea | null
  /** Role pairings switched off in Settings (id → false). */
  enabled?: Record<string, boolean>
  /** Players who must be in the XI. */
  mustPlay?: Set<string>
  /** Foot strength: the more left-footed of a pair plays on the left. */
  foot?: (p: PlayerRow) => Feet
}

/* ------------------------------------------------------------------ shapes */

export interface ShapeCandidate {
  key: string
  label: string
  /** Where the shape comes from. */
  from: string
  slots: TacticSlot[]
}

const shapeKey = (slots: TacticSlot[]) =>
  slots
    .map((s) => `${s.position}>${s.positionOop ?? s.position}`)
    .sort()
    .join(',')

/** Common formations and every shape FM's template tactics use, without repeats. */
export function candidateShapes(
  styles: TacticalStyle[],
  roles: RoleDef[],
  codes: FmCodes,
): ShapeCandidate[] {
  const out = new Map<string, ShapeCandidate>()
  for (const [name, list] of Object.entries(FORMATIONS)) {
    const slots = list.map((position) => ({ position, positionOop: position }))
    out.set(shapeKey(slots), { key: shapeKey(slots), label: name, from: 'Formation', slots })
  }
  for (const t of FM_TEMPLATES) {
    const read = templateTactic(t, styles, roles, codes)
    if (read.slots.length !== 11 || read.slots.some((s) => !s.position)) continue
    const slots: TacticSlot[] = read.slots.map((s) => ({
      position: s.position,
      positionOop: s.positionOop ?? s.position,
      side: s.side ?? null,
      sideOop: s.sideOop ?? null,
    }))
    const key = shapeKey(slots)
    if (out.has(key)) continue
    const ip = formationLabel(slots.map((s) => s.position))
    const oop = formationLabel(slots.map((s) => s.positionOop ?? s.position))
    out.set(key, {
      key,
      label: ip === oop ? ip : `${ip} / ${oop} out of possession`,
      from: 'Shape used by an FM27 template',
      slots,
    })
  }
  return [...out.values()]
}

/** The formations a game idea uses, as shapes to build. */
export function ideaShapes(idea: GameIdea): ShapeCandidate[] {
  return idea.shapes.flatMap((name) => {
    const list = FORMATIONS[name]
    if (!list) return []
    const slots = list.map((position) => ({ position, positionOop: position }))
    return [{ key: shapeKey(slots), label: name, from: `Suits ${idea.name}`, slots }]
  })
}

/* ------------------------------------------------------------------ build */

export interface SlotPick {
  player: PlayerRow | null
  /** Role fit of the player in the slot (average of both phases). */
  score: number | null
  outOfPosition: boolean
}

export interface BuiltTactic {
  shape: ShapeCandidate
  slots: TacticSlot[]
  picks: SlotPick[]
  /** Average role fit of the XI. */
  fit: number
  /** 0–100: the XI against what the idea needs from each line (null without an idea). */
  ideaMatch: number | null
  /** Average fit of the best player left on the bench for each position. */
  depth: number
  outOfPosition: number
  /** Ranking value: fit, depth, out of position. */
  rank: number
  /** FM's warnings left (none could be removed without a big loss). */
  warnings: string[]
  /** Role pairings still not met. */
  unpaired: string[]
  /** Role changes made for the pairings and to avoid FM warnings, with the reason. */
  changes: string[]
  /** The squad's best players (by their best role) who are not in this XI. */
  leftOut: { player: PlayerRow; score: number }[]
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

/** Cached role scores for the whole squad. */
export function scoreTable(ctx: BuildContext) {
  const cache = new Map<string, number | null>()
  return (p: PlayerRow, r: RoleDef) => {
    const k = `${p.id}|${r.id}`
    if (!cache.has(k)) cache.set(k, roleScore(p.attributes, r, ctx.weights))
    return cache.get(k) ?? null
  }
}
type Scorer = ReturnType<typeof scoreTable>

/** Bonus for the idea's roles at a line, best first. */
function ideaBonus(ctx: BuildContext, pos: PositionCode | null | undefined, phase: 'ip' | 'oop') {
  const line = lineOf(pos)
  const r = ctx.idea?.roles.find((x) => x.line === line)
  const list = r ? r[phase] : []
  return (id: string) => {
    const k = list.indexOf(id)
    return k < 0 ? 0 : 8 - k * 2
  }
}

/** Roles FM offers at each slot in each phase. */
function slotRoles(slots: TacticSlot[], ctx: BuildContext) {
  const text = (p: PositionCode) => POSITION_TEXT[p]
  const fmIp = fmPositions(slots, 'ip', ctx.codes)
  const fmOop = fmPositions(slots, 'oop', ctx.codes)
  const shIp = shapeOf(slots, 'ip')
  const shOop = shapeOf(slots, 'oop')
  return slots.map((s, i) => ({
    ip: rolesAt(ctx.roles, 'ip', fmIp[i], shIp, text),
    oop: rolesAt(ctx.roles, 'oop', fmOop[i], shOop, text),
    bonusIp: ideaBonus(ctx, s.position, 'ip'),
    bonusOop: ideaBonus(ctx, s.positionOop ?? s.position, 'oop'),
  }))
}

/** Roles ranked for a player: his fit, plus a bonus for the roles the idea wants there. */
function ranked(p: PlayerRow, list: RoleDef[], score: Scorer, bonus: (id: string) => number) {
  return list
    .map((r) => ({ r, s: score(p, r), v: (score(p, r) ?? 0) + bonus(r.id) }))
    .filter((x) => x.s !== null)
    .sort((a, b) => b.v - a.v)
}

/** 0–100: the player against what the idea needs from his line. */
function needScore(ctx: BuildContext, p: PlayerRow, pos: PositionCode | null | undefined) {
  const line = lineOf(pos)
  const needs = ctx.idea?.needs.filter((n) => line && n.lines.includes(line)) ?? []
  const v = needs.map((n) => needValue(p, n.attributes)).filter((x): x is number => x !== null)
  return v.length ? ((avg(v) - 1) / 19) * 100 : null
}

/** Fill a shape with the squad: XI, roles, then the idea's role pairings and FM's warnings. */
export function buildShape(
  shape: ShapeCandidate,
  ctx: BuildContext,
  score: Scorer,
  fix = true,
): BuiltTactic {
  const options = slotRoles(shape.slots, ctx)
  const squad = ctx.squad
  const roleValue = (p: PlayerRow, i: number) => {
    const a = ranked(p, options[i].ip, score, options[i].bonusIp)[0]
    const b = ranked(p, options[i].oop, score, options[i].bonusOop)[0]
    const v = [a?.s, b?.s].filter((x): x is number => x != null)
    return v.length ? avg(v) : 0
  }
  // A player's value in a slot: his role fit, and what the idea needs from that line
  const value = (p: PlayerRow, i: number) => {
    const role = roleValue(p, i)
    const need = needScore(ctx, p, shape.slots[i].position)
    return need === null ? role : role * 0.6 + need * 0.4
  }
  const values = squad.map((p) => shape.slots.map((_, i) => value(p, i)))
  const plays = squad.map((p) => shape.slots.map((s) => playsPosition(p, s.position)))
  const playsOop = squad.map((p) =>
    shape.slots.map((s) => playsPosition(p, s.positionOop ?? s.position)),
  )

  // Slots x players: in position first; must-play players before anyone else
  const cost = shape.slots.map((_, i) =>
    squad.map((p, j) => {
      let c = plays[j][i] ? -values[j][i] : 1000 - values[j][i]
      if (!playsOop[j][i]) c += 5
      if (ctx.mustPlay?.has(p.id)) c -= 3000
      return c
    }),
  )
  const width = Math.max(squad.length, shape.slots.length)
  const chosenCols = assign(
    cost.map((row) => [...row, ...new Array(width - row.length).fill(9000)]),
  )
  let xi = chosenCols.map((j) => (j >= 0 && j < squad.length ? squad[j] : null))
  // Left-footed on the left of a pair (roles are picked for each player after this)
  if (ctx.foot) {
    const ids = footSides(
      shape.slots,
      xi.map((p) => p?.id ?? null),
      squad,
      ctx.foot,
    )
    xi = ids.map((id) => squad.find((p) => p.id === id) ?? null)
  }

  // Each player in the role the idea wants there, if he suits it
  let slots: TacticSlot[] = shape.slots.map((s, i) => {
    const p = xi[i]
    return {
      ...s,
      player: p?.id ?? null,
      role: p ? (ranked(p, options[i].ip, score, options[i].bonusIp)[0]?.r.id ?? null) : null,
      roleOop: p ? (ranked(p, options[i].oop, score, options[i].bonusOop)[0]?.r.id ?? null) : null,
    }
  })

  const changes: string[] = []
  const roleName = (id: string | null | undefined) =>
    ctx.roles.find((r) => r.id === id)?.name ?? id ?? '–'
  const warnCount = (ss: TacticSlot[]) =>
    roleWarnings(ss, ctx.roles, ctx.warnings, ctx.codes).length
  const links = ROLE_LINKS.filter((l) => ctx.enabled?.[l.id] !== false)
  const broken = (ss: TacticSlot[]) => links.filter((l) => l.check(ss))
  const roleSet = (ss: TacticSlot[], i: number, phase: 'ip' | 'oop', id: string) =>
    ss.map((x, j) => (j === i ? { ...x, [phase === 'ip' ? 'role' : 'roleOop']: id } : x))

  if (fix) {
    // Role pairings: the change that mends a pairing for the least fit
    for (let step = 0; step < 10; step++) {
      const link = broken(slots)[0]
      const hit = link?.check(slots)
      if (!link || !hit) break
      let best: { slots: TacticSlot[]; loss: number; text: string } | null = null
      const before = broken(slots).length
      for (const i of hit.slots) {
        const p = xi[i]
        if (!p) continue
        const list = ranked(
          p,
          hit.phase === 'ip' ? options[i].ip : options[i].oop,
          score,
          hit.phase === 'ip' ? options[i].bonusIp : options[i].bonusOop,
        )
        const current = list.find(
          (x) => x.r.id === (hit.phase === 'ip' ? slots[i].role : slots[i].roleOop),
        )
        for (const alt of list.filter((x) => hit.allowed.includes(x.r.id))) {
          const trial = roleSet(slots, i, hit.phase, alt.r.id)
          if (broken(trial).length >= before || warnCount(trial) > warnCount(slots)) continue
          const loss = (current?.s ?? 0) - (alt.s ?? 0)
          if (!best || loss < best.loss)
            best = {
              slots: trial,
              loss,
              text: `${p.name}: ${roleName(current?.r.id)} → ${alt.r.name}. ${hit.why}`,
            }
        }
      }
      if (!best) break
      slots = best.slots
      changes.push(best.text)
    }

    // Fewer FM warnings, without breaking a pairing
    let warn = warnCount(slots)
    for (let step = 0; warn > 0 && step < 12; step++) {
      let best: { slots: TacticSlot[]; warn: number; loss: number; text: string } | null = null
      const linksBefore = broken(slots).length
      slots.forEach((s, i) => {
        const p = xi[i]
        if (!p) return
        for (const phase of ['ip', 'oop'] as const) {
          const list = ranked(
            p,
            phase === 'ip' ? options[i].ip : options[i].oop,
            score,
            phase === 'ip' ? options[i].bonusIp : options[i].bonusOop,
          )
          const current = list.find((x) => x.r.id === (phase === 'ip' ? s.role : s.roleOop))
          for (const alt of list.slice(0, 8)) {
            if (alt.r.id === current?.r.id) continue
            const loss = (current?.s ?? 0) - (alt.s ?? 0)
            if (loss > 12) continue
            const trial = roleSet(slots, i, phase, alt.r.id)
            const w = warnCount(trial)
            if (w >= warn || broken(trial).length > linksBefore) continue
            if (!best || w < best.warn || (w === best.warn && loss < best.loss))
              best = {
                slots: trial,
                warn: w,
                loss,
                text: `${p.name}: ${roleName(current?.r.id)} → ${alt.r.name}. FM would warn about the combination.`,
              }
          }
        }
      })
      if (!best) break
      const b: { slots: TacticSlot[]; warn: number; text: string } = best
      slots = b.slots
      warn = b.warn
      changes.push(b.text)
    }
  }

  const picks: SlotPick[] = slots.map((s, i) => {
    const p = xi[i]
    if (!p) return { player: null, score: null, outOfPosition: false }
    const r = [s.role, s.roleOop]
      .map((id) => ctx.roles.find((x) => x.id === id))
      .filter((x): x is RoleDef => !!x)
      .map((x) => score(p, x))
      .filter((x): x is number => x !== null)
    return {
      player: p,
      score: r.length ? Math.round(avg(r)) : null,
      outOfPosition: !playsPosition(p, s.position),
    }
  })
  const fit = Math.round(avg(picks.filter((x) => x.score !== null).map((x) => x.score!)))
  const needs = slots.flatMap((s, i) => {
    const p = xi[i]
    const n = p ? needScore(ctx, p, s.position) : null
    return n === null ? [] : [n]
  })
  const ideaMatch = needs.length ? Math.round(avg(needs)) : null
  const inXi = new Set(xi.filter(Boolean).map((p) => p!.id))
  const depth = Math.round(
    avg(
      shape.slots.map((_, i) =>
        Math.max(
          0,
          ...squad.flatMap((p, j) => (!inXi.has(p.id) && plays[j][i] ? [values[j][i]] : [])),
        ),
      ),
    ),
  )
  const outOfPosition = picks.filter((x) => x.outOfPosition).length
  const leftOut = bestPlayers(ctx, score)
    .filter((x) => !inXi.has(x.player.id))
    .slice(0, 3)
  const warnings = fix ? roleWarnings(slots, ctx.roles, ctx.warnings, ctx.codes) : []
  const unpaired = fix ? broken(slots).map((l) => l.name) : []
  return {
    shape,
    slots,
    picks,
    fit,
    ideaMatch,
    depth,
    outOfPosition,
    rank:
      (ideaMatch === null ? fit * 0.85 : fit * 0.5 + ideaMatch * 0.35) +
      depth * 0.15 -
      outOfPosition * 6 -
      warnings.length * 2 -
      unpaired.length * 3,
    warnings,
    unpaired,
    changes,
    leftOut,
  }
}

/** The squad's 11 best players by their best role at a position they play. */
function bestPlayers(ctx: BuildContext, score: Scorer) {
  return ctx.squad
    .map((p) => {
      const s = ctx.roles
        .filter((r) => r.positions.some((pos) => playsPositionText(p, pos)))
        .map((r) => score(p, r) ?? 0)
      return { player: p, score: Math.max(0, ...s) }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 11)
}
const playsPositionText = (p: PlayerRow, text: string) => {
  const code = (Object.keys(POSITION_TEXT) as PositionCode[]).find(
    (c) => POSITION_TEXT[c] === text || (c === 'ST' && text === 'ST'),
  )
  return code ? playsPosition(p, code) : false
}

/** Every shape built for the squad, best first; FM warnings are fixed for the top ones. */
export function buildAll(shapes: ShapeCandidate[], ctx: BuildContext, top = 12): BuiltTactic[] {
  const score = scoreTable(ctx)
  const rough = shapes
    .map((s) => buildShape(s, ctx, score, false))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, top)
  return rough.map((b) => buildShape(b.shape, ctx, score, true)).sort((a, b) => b.rank - a.rank)
}

/* ------------------------------------------------------------------ team instructions */
