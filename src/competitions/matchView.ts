/** Helpers for the match page: goal lists, running score, player of the match, pitch places. */
import { pitchPlaces } from '../tactics/positions'
import type { PositionCode } from '../tactics/types'
import { extraTime } from './view'
import { EVENT, type Fixture, type MatchEvent, type ReportPlayer } from './types'

export const isGoal = (e: MatchEvent) => e[1] <= EVENT.penalty

/** Goals in order with the score after each. */
export function goalTimeline(f: Fixture): { e: MatchEvent; score: [number, number] }[] {
  const score: [number, number] = [0, 0]
  return (f.events ?? []).filter(isGoal).map((e) => {
    score[e[0]]++
    return { e, score: [score[0], score[1]] }
  })
}

/** Scorers per side, one entry per player with all his minutes: "Džeko 23′, 67′ (pen)". */
export function scorerLines(f: Fixture, side: 0 | 1): { name: string; minutes: string[] }[] {
  const out = new Map<string, string[]>()
  for (const [s, type, minute, added, scorer] of (f.events ?? []).filter(isGoal)) {
    if (s !== side) continue
    const name = scorer ?? 'Unknown'
    const tag = type === EVENT.penalty ? ' (pen)' : type === EVENT.ownGoal ? ' (og)' : ''
    out.set(name, [...(out.get(name) ?? []), `${added ? `${minute}+${added}` : minute}′${tag}`])
  }
  return [...out].map(([name, minutes]) => ({ name, minutes }))
}

/** Highest-rated player of the match (both teams), with his side. */
export function playerOfMatch(
  home: ReportPlayer[] | undefined,
  away: ReportPlayer[] | undefined,
): { p: ReportPlayer; side: 0 | 1 } | null {
  let best: { p: ReportPlayer; side: 0 | 1 } | null = null
  for (const [list, side] of [
    [home ?? [], 0],
    [away ?? [], 1],
  ] as const)
    for (const p of list)
      if (p.rating !== null && (!best || p.rating > (best.p.rating ?? 0))) best = { p, side }
  return best
}

/** Lines from the back, for spacing a starting eleven evenly on its half. */
const ROWS: PositionCode[][] = [
  ['GK'],
  ['DL', 'DC', 'DR'],
  ['WBL', 'WBR', 'DM'],
  ['ML', 'MC', 'MR'],
  ['AML', 'AMC', 'AMR'],
  ['ST'],
]

/**
 * Starters with their place on their own half (x across, y from own goal line, both 0–1): the
 * lines they use are spread evenly, so neighbouring lines never overlap.
 */
export function startersOnPitch(players: ReportPlayer[]) {
  const xi = players.filter((p) => p.start)
  const codes = xi.map((p) => (p.pos as PositionCode) ?? null)
  const places = pitchPlaces(codes)
  const rowOf = (c: PositionCode | null) => (c ? ROWS.findIndex((r) => r.includes(c)) : 3)
  const used = [...new Set(codes.map(rowOf).filter((r) => r > 0))].sort((a, b) => a - b)
  const depth = (r: number) =>
    r === 0 ? 0.04 : used.length < 2 ? 0.6 : 0.28 + (used.indexOf(r) / (used.length - 1)) * 0.66
  return xi.map((p, i) => ({ p, x: places[i].x, y: depth(rowOf(codes[i])) }))
}

/** How long the match ran, for the timeline: 120 with extra time, else 90. */
export const matchLength = (f: Fixture) => (extraTime(f) ? 120 : 90)

export const ratingColor = (r: number | null) =>
  r === null
    ? 'text-muted'
    : r >= 8
      ? 'text-emerald-400'
      : r >= 7
        ? 'text-lime-300'
        : r >= 6.5
          ? 'text-text'
          : r >= 6
            ? 'text-amber-400'
            : 'text-red-400'

export const ratingBg = (r: number | null) =>
  r === null
    ? 'bg-slate-600'
    : r >= 8
      ? 'bg-emerald-500'
      : r >= 7
        ? 'bg-lime-500'
        : r >= 6.5
          ? 'bg-slate-500'
          : r >= 6
            ? 'bg-amber-500'
            : 'bg-red-500'

/** "Mateo Pellegrino" → "Pellegrino" (one-word names stay as they are). */
export const lastName = (name: string) => name.split(' ').slice(1).join(' ') || name
