import type { AppConfig } from '../data/config'
import type { CompetitionInfo, CompetitionsFile, Fixture, SaveCompetition } from './types'
import { EVENT } from './types'

/** Name and type of a competition, or null when the user has not named it yet. */
export function compInfo(config: AppConfig, comp: SaveCompetition): CompetitionInfo | null {
  return comp.databaseId != null ? (config.competitions[String(comp.databaseId)] ?? null) : null
}

export const compLabel = (config: AppConfig, comp: SaveCompetition) =>
  compInfo(config, comp)?.name ?? `Competition ${comp.databaseId ?? comp.id}`

/** The first team's own fixtures in a competition. */
export function myFixtures(file: CompetitionsFile, comp: SaveCompetition): Fixture[] {
  return comp.fixtures.filter(
    (f) =>
      (f.home === file.club && (f.homeSlot ?? 0) === 0) ||
      (f.away === file.club && (f.awaySlot ?? 0) === 0),
  )
}

export const fixtureKey = (f: Fixture) => `${f.date}_${f.home}_${f.away}`

export const scoreText = (f: Fixture) =>
  f.played && f.hg !== null
    ? `${f.hg} – ${f.ag}${f.pens ? ` (${f.pens[0]}–${f.pens[1]} pens)` : ''}`
    : (f.time ?? 'v')

/** Goals by half-time (goals up to 45+ minutes), or null when the save has no goal times. */
export function halfTime(f: Fixture): [number, number] | null {
  const goals = (f.events ?? []).filter(([, t]) => t <= EVENT.penalty)
  if (!f.played || f.hg === null || f.ag === null || goals.length !== f.hg + f.ag) return null
  const first = goals.filter(([, , minute]) => minute <= 45)
  return [first.filter(([s]) => s === 0).length, first.filter(([s]) => s === 1).length]
}

/** The club that won on penalties, if the match went to a shoot-out. */
export const pensWinner = (f: Fixture) =>
  f.pens ? (f.pens[0] > f.pens[1] ? f.home : f.away) : null

/** Result for the club: W/D/L, or null when not played. */
export function resultFor(f: Fixture, club: number): 'W' | 'D' | 'L' | null {
  if (!f.played || f.hg === null || f.ag === null) return null
  const [mine, theirs] = f.home === club ? [f.hg, f.ag] : [f.ag, f.hg]
  return mine > theirs ? 'W' : mine === theirs ? 'D' : 'L'
}

export interface TieSide {
  club: number | null
  name: string
  nation?: number | null
  /** Unique ID for the crest. */
  crest?: number | null
}

export interface Tie {
  key: string
  a: TieSide
  b: TieSide
  legs: Fixture[]
  /** Aggregate goals for a and b over the played legs. */
  agg: [number, number] | null
  /** Club that won the tie on penalties. */
  pensWinner?: number | null
}

export interface CupRound {
  /** Stable key: round code and path, or the stage for a round with no code. */
  key: string
  /** Every FM stage in the round (first and second legs are separate stages). */
  stages: (number | null)[]
  code: number | null
  /** FM's phase (path) when the round is split by it. */
  phase: number | null
  name: string
  /** Earliest date of the round. */
  date: string | null
  ties: Tie[]
  /** A league phase (one table, several matchdays): its games; ties is then empty. */
  league?: Fixture[]
}

/** Path / phase names: the user's (Settings > Names), else those checked on a save. */
export const DEFAULT_PHASES: Record<string, string> = {
  // UEFA Champions League (checked on the user's save against the real draw)
  '1301394:0': 'Champions Path',
  '1301394:1': 'League Path',
  '1301394:2': 'League phase',
}

function phaseName(
  phases: Record<string, string>,
  compDbId: number | null,
  phase: number | null,
): string | null {
  if (phase === null || phase === undefined) return null
  const key = `${compDbId}:${phase}`
  return phases[key] ?? DEFAULT_PHASES[key] ?? null
}

/** A stage played as a league: many clubs, each meeting several different opponents. */
function isLeagueStage(fx: Fixture[]): boolean {
  if (fx[0]?.round != null) return false
  const games = new Map<number, number>()
  for (const f of fx)
    for (const c of [f.home, f.away]) if (c !== null) games.set(c, (games.get(c) ?? 0) + 1)
  const pairs = new Set(fx.map((f) => [f.home, f.away].sort().join('-')))
  return games.size >= 8 && pairs.size === fx.length && Math.min(...games.values()) >= 3
}

/**
 * A cup's rounds in order. Games of the same round code and path are one round (FM keeps each
 * leg as a stage of its own); the two legs of a tie are put together with the aggregate. A
 * stage played as a league (the Champions League's league phase) is one round with its games.
 */
export function cupRounds(
  comp: SaveCompetition,
  roundNames: Record<string, string>,
  phases: Record<string, string> = {},
): CupRound[] {
  const byStage = new Map<number | null, Fixture[]>()
  for (const f of comp.fixtures) byStage.set(f.stage, [...(byStage.get(f.stage) ?? []), f])
  // Group the stages into rounds
  const groups = new Map<string, { stages: (number | null)[]; fx: Fixture[]; league: boolean }>()
  for (const [stage, fx] of byStage) {
    const league = isLeagueStage(fx)
    const code = fx[0]?.round ?? null
    const phase = fx[0]?.phase ?? null
    const key = league || code === null ? `s${stage}` : `${code}|${phase ?? ''}`
    const g = groups.get(key) ?? { stages: [], fx: [], league }
    g.stages.push(stage)
    g.fx.push(...fx)
    groups.set(key, g)
  }
  // Codes played in more than one path get the path in their name
  const pathsOf = new Map<number, Set<number | null>>()
  for (const { fx } of groups.values()) {
    const code = fx[0]?.round
    if (code == null) continue
    pathsOf.set(code, (pathsOf.get(code) ?? new Set()).add(fx[0]?.phase ?? null))
  }
  const firstDate = (fx: Fixture[]) => fx.map((f) => f.date ?? '').sort()[0] ?? null
  const ordered = [...groups.entries()].sort(
    ([ka, a], [kb, b]) =>
      (firstDate(a.fx) ?? '').localeCompare(firstDate(b.fx) ?? '') || ka.localeCompare(kb),
  )
  return ordered.map(([key, { stages, fx, league }], i) => {
    const code = fx[0]?.round ?? null
    const phase = fx[0]?.phase ?? null
    const path = phaseName(phases, comp.databaseId, phase)
    const base = code !== null ? roundNames[String(code)] : null
    const split = code !== null && (pathsOf.get(code)?.size ?? 0) > 1
    const name = league
      ? (path ?? base ?? 'League phase')
      : base
        ? split && path
          ? `${base} · ${path}`
          : base
        : `Round ${i + 1}`
    const sorted = [...fx].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
    return {
      key,
      stages,
      code,
      phase: split || league ? phase : null,
      name,
      date: firstDate(fx),
      ties: league ? [] : tiesOf(sorted),
      ...(league ? { league: sorted } : {}),
    }
  })
}

/** Games paired into ties (one or two legs, in date order), with the aggregate. */
function tiesOf(fx: Fixture[]): Tie[] {
  const ties = new Map<string, Tie>()
  for (const f of fx) {
    const pair = [f.home, f.away].sort((x, y) => (x ?? 0) - (y ?? 0)).join('-')
    const tie = ties.get(pair) ?? {
      key: pair,
      a: {
        club: f.home,
        name: f.homeShort ?? f.homeName ?? '?',
        nation: f.homeNation ?? null,
        crest: f.homeId ?? null,
      },
      b: {
        club: f.away,
        name: f.awayShort ?? f.awayName ?? '?',
        nation: f.awayNation ?? null,
        crest: f.awayId ?? null,
      },
      legs: [],
      agg: null,
    }
    tie.legs.push(f)
    ties.set(pair, tie)
  }
  for (const tie of ties.values()) {
    const played = tie.legs.filter((l) => l.played && l.hg !== null)
    if (!played.length) continue
    tie.agg = played.reduce<[number, number]>(
      ([a, b], l) => (l.home === tie.a.club ? [a + l.hg!, b + l.ag!] : [a + l.ag!, b + l.hg!]),
      [0, 0],
    )
    const shootout = played.find((l) => l.pens)
    if (shootout) tie.pensWinner = pensWinner(shootout)
  }
  return [...ties.values()]
}

/** The club that went through, once every leg is played (null while open or unknown). */
export function tieWinner(t: Tie): number | null {
  if (!t.agg || !t.legs.every((l) => l.played)) return null
  if (t.agg[0] !== t.agg[1]) return t.agg[0] > t.agg[1] ? t.a.club : t.b.club
  return t.pensWinner ?? null
}

/** A club's goals in one game. */
export function goalsOf(f: Fixture, club: number | null): number | null {
  if (!f.played || f.hg === null || f.ag === null) return null
  return f.home === club ? f.hg : f.ag
}

export interface Leader {
  key: string
  name: string
  club: string | null
  /** Club Unique ID, for the crest. */
  clubId?: number | null
  apps: number
  goals: number
  assists: number
  rating: number | null
}

/** Per-player totals in a competition (from FM's per-match stats). */
export function leaders(file: CompetitionsFile, compId: number): Leader[] {
  const crests = crestIds(file)
  const by = new Map<string, Leader & { ratingSum: number; rated: number }>()
  const add = (
    key: string,
    name: string | null,
    club: number | null,
    clubName: string | null,
    m: { goals: number | null; assists: number | null; rating: number | null },
  ) => {
    const l = by.get(key) ?? {
      key,
      name: name ?? '?',
      club: clubName,
      clubId: club != null ? (crests.get(club) ?? null) : null,
      apps: 0,
      goals: 0,
      assists: 0,
      rating: null,
      ratingSum: 0,
      rated: 0,
    }
    l.apps++
    l.goals += m.goals ?? 0
    l.assists += m.assists ?? 0
    if (m.rating) {
      l.ratingSum += m.rating
      l.rated++
    }
    by.set(key, l)
  }
  // FM's per-match records: every competition, but only some teams
  const seen = new Set<string>()
  for (const m of file.playerMatches) {
    if (m.comp !== compId) continue
    const key = String(m.uniqueId ?? m.name)
    seen.add(`${key}|${m.date}`)
    add(key, m.name, m.club, m.clubName, m)
  }
  // Match reports (both squads of your club's games) fill in the games those records miss
  const fixtures = file.competitions.find((c) => c.id === compId)?.fixtures ?? []
  for (const s of file.squads ?? []) {
    const f = fixtures.find((x) => x.date === s.date && x.home === s.home && x.away === s.away)
    if (!f) continue
    for (const [players, club, clubName] of [
      [s.homePlayers, s.home, f.homeShort ?? f.homeName],
      [s.awayPlayers, s.away, f.awayShort ?? f.awayName],
    ] as const)
      for (const p of players ?? []) {
        if (p.id === null || (!p.start && p.on === null)) continue
        const key = String(p.id)
        if (seen.has(`${key}|${s.date}`)) continue
        seen.add(`${key}|${s.date}`)
        add(key, p.name, club, clubName, p)
      }
  }
  return [...by.values()].map(({ ratingSum, rated, ...l }) => ({
    ...l,
    rating: rated ? Math.round((ratingSum / rated) * 100) / 100 : null,
  }))
}

export const seasonLabel = (year: number) => `${year}/${String((year + 1) % 100).padStart(2, '0')}`

/** True when the competition has clubs from more than one country (show flags then). */
export function isInternational(fixtures: Fixture[]): boolean {
  const nations = new Set<number>()
  for (const f of fixtures)
    for (const n of [f.homeNation, f.awayNation]) if (n != null) nations.add(n)
  return nations.size > 1
}

/** Club Unique IDs (for crests) by the save's club key, from the fixtures. */
export function crestIds(file: CompetitionsFile): Map<number, number> {
  const out = new Map<number, number>()
  for (const c of file.competitions)
    for (const f of c.fixtures) {
      if (f.home !== null && f.homeId != null) out.set(f.home, f.homeId)
      if (f.away !== null && f.awayId != null) out.set(f.away, f.awayId)
    }
  return out
}

/** Went to extra time: FM logs nothing after 90 in normal time (stoppage time counts as 90),
 *  so any goal or shoot-out kick after 90 means extra time was played. */
export const extraTime = (f: Fixture) => !!f.events?.some(([, , minute]) => minute > 90)

interface BracketSlot {
  /** The real tie, or null: a round not drawn yet (with a / b) or an empty place (a bye). */
  tie: Tie | null
  /** For a round not drawn yet: the clubs known to go through to it. */
  a?: TieSide | null
  b?: TieSide | null
  /** Nothing here: the club came into the next round without playing this one. */
  empty?: boolean
}

export interface BracketColumn {
  name: string
  /** Twice as many places as the column after it; place i leads to place i / 2 there. */
  slots: BracketSlot[]
}

const sideOf = (t: Tie | null): TieSide | null => {
  if (!t) return null
  const w = tieWinner(t)
  return w === null ? null : w === t.a.club ? t.a : t.b
}

/**
 * The knockout bracket, up to the final. Going back from the last round, a round belongs to it
 * when its winners all play in the round after; clubs that come in later (byes) leave an empty
 * place. Rounds not drawn yet are added with the winners known so far. Null when there is no
 * knockout chain of two rounds or more.
 */
export function bracket(rounds: CupRound[]): BracketColumn[] | null {
  const ko = rounds.filter((r) => !r.league && r.phase === null && r.ties.length)
  if (!ko.length) return null
  const chain = [ko[ko.length - 1]]
  // The last round can be drawn only in part (Champions League quarter-finals: a tie is in
  // the save once both its clubs are through): its places are then half the round before's
  let size = chain[0].ties.length
  for (let i = ko.length - 2; i >= 0; i--) {
    const r = ko[i]
    const next = chain[0]
    const partial =
      chain.length === 1 && r.ties.length % 2 === 0 && next.ties.length < r.ties.length / 2
    if (r.ties.length > next.ties.length * 2 && !partial) break
    const nextClubs = new Set(next.ties.flatMap((t) => [t.a.club, t.b.club]))
    const winners = r.ties.map(tieWinner).filter((w) => w !== null)
    if (!winners.length || winners.some((w) => !nextClubs.has(w))) break
    if (partial) size = r.ties.length / 2
    chain.unshift(r)
  }
  // Last real round in its own order, then each earlier round placed under the ties it feeds
  const last = chain.length - 1
  const columns: BracketColumn[] = []
  // Places not drawn yet: filled with the clubs going through, once the round before is laid out
  const pending = new Set<BracketSlot>()
  const lastSlots: BracketSlot[] = chain[last].ties.map((tie) => ({ tie }))
  while (lastSlots.length < size) {
    const slot: BracketSlot = { tie: null, a: null, b: null }
    pending.add(slot)
    lastSlots.push(slot)
  }
  columns[last] = { name: chain[last].name, slots: lastSlots }
  for (let k = last - 1; k >= 0; k--) {
    const pool = [...chain[k].ties]
    const take = (club: number | null | undefined) => {
      if (club == null) return null
      const i = pool.findIndex((p) => p.a.club === club || p.b.club === club)
      return i >= 0 ? pool.splice(i, 1)[0] : null
    }
    const slots: BracketSlot[] = []
    for (const s of columns[k + 1].slots)
      for (const c of s.tie ? [s.tie.a.club, s.tie.b.club] : [null, null]) {
        const tie = take(c)
        slots.push(tie ? { tie } : { tie: null, empty: true })
      }
    // Ties whose winner is not known yet go into the empty places left
    for (const tie of pool) {
      const i = slots.findIndex((s) => s.empty)
      if (i >= 0) slots[i] = { tie }
    }
    columns[k] = { name: chain[k].name, slots }
    columns[k + 1].slots.forEach((s, i) => {
      if (!pending.has(s)) return
      s.a = sideOf(slots[2 * i]?.tie ?? null)
      s.b = sideOf(slots[2 * i + 1]?.tie ?? null)
    })
  }
  // Rounds still to come, down to the final
  while (columns.at(-1)!.slots.length > 1) {
    const prev = columns.at(-1)!.slots
    const n = prev.length / 2
    if (!Number.isInteger(n)) break
    columns.push({
      name: n === 1 ? 'Final' : n === 2 ? 'Semi-finals' : n === 4 ? 'Quarter-finals' : 'Next round',
      slots: Array.from({ length: n }, (_, i) => ({
        tie: null,
        a: sideOf(prev[2 * i].tie),
        b: sideOf(prev[2 * i + 1].tie),
      })),
    })
  }
  return columns.length > 1 ? columns : null
}

/**
 * League phase zones from the rounds after it: clubs in the next round (play-offs) and clubs
 * that skip it straight into the round after. Null until both rounds are in the save.
 */
export function leagueZones(
  rounds: CupRound[],
  league: CupRound,
  compDbId: number | null = null,
): { direct: number; playoff: number } | null {
  return leagueZonesFromRounds(rounds, league) ?? DEFAULT_ZONES[String(compDbId)] ?? null
}

/** Zones before the later rounds are drawn: the Champions League's, as found in the user's
 *  save once they were (8 straight to the round of 16, the next 16 to the play-offs). */
const DEFAULT_ZONES: Record<string, { direct: number; playoff: number }> = {
  '1301394': { direct: 8, playoff: 16 },
}

function leagueZonesFromRounds(
  rounds: CupRound[],
  league: CupRound,
): { direct: number; playoff: number } | null {
  const i = rounds.indexOf(league)
  const next = rounds[i + 1]
  const after = rounds[i + 2]
  if (!next?.ties.length || !after?.ties.length) return null
  const inNext = new Set(next.ties.flatMap((t) => [t.a.club, t.b.club]))
  const direct = after.ties.flatMap((t) => [t.a.club, t.b.club]).filter((c) => !inNext.has(c))
  return { direct: direct.length, playoff: inNext.size }
}
