/**
 * Match analysis: every game you played with what the save keeps for it (formations, team
 * stats, goal minutes, line-ups), and the groupings the Competitions page shows (game state,
 * goal timing, xG against the result, splits, form, players).
 */
import type { AppConfig } from '../data/config'
import type { MatchLogRow } from '../tactics/types'
import { matchFormations } from './formation'
import { leagueTable } from './league'
import { allGames, type PlayedGame, type Record3 } from './records'
import { EVENT, type CompetitionKind, type ReportPlayer, type TeamStats } from './types'
import { compInfo, fixtureKey, halfTime, myFixtures, resultFor } from './view'

export type Result = 'W' | 'D' | 'L'

export interface Game {
  key: string
  g: PlayedGame
  date: string
  season: number | null
  compName: string
  compDbId: number | null
  kind: CompetitionKind
  home: boolean
  opponent: { club: number | null; crest: number | null; name: string }
  gf: number
  ga: number
  result: Result
  mine: string | null
  theirs: string | null
  /** From the match report (null when the save has none). */
  us: TeamStats | null
  them: TeamStats | null
  /** Your matchday squad with each player's match stats. */
  players: ReportPlayer[]
  /** Goals in time order: minute, added minutes, yours or not. Null without goal times. */
  goals: { minute: number; added: number; mine: boolean }[] | null
  /** The opponent's place in your league that season: top or bottom half (null: not in it). */
  oppHalf: 'top' | 'bottom' | null
  tacticId: string | null
  log: MatchLogRow | null
}

/** Every game you played, newest first, with what the save keeps for it. */
export function analysisGames(
  files: Parameters<typeof allGames>[0],
  config: AppConfig,
  log: MatchLogRow[],
): Game[] {
  const byKey = new Map(log.map((r) => [r.match_key, r]))
  // Your league's table each season, for the opponents' places
  const halves = new Map<number | null, Map<number, 'top' | 'bottom'>>()
  for (const file of files) {
    const league = file.competitions.find(
      (c) => compInfo(config, c)?.kind === 'league' && myFixtures(file, c).length > 0,
    )
    const table = league ? leagueTable(league.fixtures) : []
    halves.set(
      file.season,
      new Map(table.map((r) => [r.club, r.position <= table.length / 2 ? 'top' : 'bottom'])),
    )
  }
  return allGames(files, config).flatMap((g): Game[] => {
    const { f, file } = g
    const result = resultFor(f, file.club)
    if (!result || f.hg === null || f.ag === null) return []
    const home = f.home === file.club
    const comp = file.competitions.find((c) => c.id === g.compId)
    const kind = (comp && compInfo(config, comp)?.kind) ?? 'cup'
    const report = file.squads?.find(
      (s) => s.date === f.date && s.home === f.home && s.away === f.away,
    )
    const both = matchFormations(file, g.compId, f)
    const key = fixtureKey(f)
    const row = byKey.get(key) ?? null
    const events = (f.events ?? []).filter(([, t]) => t <= EVENT.penalty)
    const goals =
      events.length === f.hg + f.ag
        ? events
            .map(([side, , minute, added]) => ({
              minute,
              added,
              mine: (side === 0) === home,
            }))
            .sort((a, b) => a.minute - b.minute || a.added - b.added)
        : null
    const oppClub = home ? f.away : f.home
    return [
      {
        key,
        g,
        date: f.date ?? '',
        season: file.season,
        compName: g.compName,
        compDbId: g.compDbId,
        kind,
        home,
        opponent: {
          club: oppClub,
          crest: (home ? f.awayId : f.homeId) ?? null,
          name: (home ? f.awayName : f.homeName) ?? '?',
        },
        gf: home ? f.hg : f.ag,
        ga: home ? f.ag : f.hg,
        result,
        mine: home ? both.home : both.away,
        theirs: row?.opponent_formation || (home ? both.away : both.home),
        us: (home ? report?.homeTeam : report?.awayTeam) ?? null,
        them: (home ? report?.awayTeam : report?.homeTeam) ?? null,
        players: (home ? report?.homePlayers : report?.awayPlayers) ?? [],
        goals,
        oppHalf: (oppClub != null && halves.get(file.season)?.get(oppClub)) || null,
        tacticId: row?.tactic_id ?? null,
        log: row,
      },
    ]
  })
}

export const points = (r: Result) => (r === 'W' ? 3 : r === 'D' ? 1 : 0)

export function record(games: Game[]): Record3 {
  const r: Record3 = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 }
  for (const g of games) {
    r.played++
    r.gf += g.gf
    r.ga += g.ga
    if (g.result === 'W') r.won++
    else if (g.result === 'D') r.drawn++
    else r.lost++
  }
  return r
}

export const ppg = (games: Game[]) =>
  games.length ? games.reduce((s, g) => s + points(g.result), 0) / games.length : null

/** A labelled group of games (a row that opens its games). */
export interface Group {
  label: string
  games: Game[]
  hint?: string
}

/** Games grouped by a key, most played first. */
export function groupBy(games: Game[], key: (g: Game) => string | null): Group[] {
  const out = new Map<string, Game[]>()
  for (const g of games) {
    const k = key(g)
    if (!k) continue
    out.set(k, [...(out.get(k) ?? []), g])
  }
  return [...out.entries()]
    .map(([label, games]) => ({ label, games }))
    .sort((a, b) => b.games.length - a.games.length)
}

/** Home / away, league / cup / friendly, and the opponent's half of your league. */
export function splits(games: Game[]): Group[] {
  const by = (label: string, test: (g: Game) => boolean, hint?: string): Group => ({
    label,
    games: games.filter(test),
    hint,
  })
  return [
    by('Home', (g) => g.home),
    by('Away', (g) => !g.home),
    by('League', (g) => g.kind === 'league'),
    by('Cups', (g) => g.kind === 'cup'),
    by('Friendlies', (g) => g.kind === 'friendlies'),
    by(
      'Top half of your league',
      (g) => g.oppHalf === 'top',
      "The opponent's place in your league's table that season (now, or at its end).",
    ),
    by('Bottom half of your league', (g) => g.oppHalf === 'bottom'),
    by('Not in your league', (g) => g.oppHalf === null),
  ].filter((x) => x.games.length > 0)
}

/** Running score after each goal, yours first. */
function scoreline(g: Game) {
  let us = 0
  let them = 0
  return (g.goals ?? []).map((x) => {
    if (x.mine) us++
    else them++
    return [us, them] as const
  })
}

/** How games went once the score changed: first goal, half-time, leads lost, comebacks. */
export function gameState(games: Game[]): Group[] {
  const timed = games.filter((g) => g.goals)
  const ht = (g: Game) => {
    const h = halfTime(g.g.f)
    if (!h) return null
    const [us, them] = g.home ? h : [h[1], h[0]]
    return us > them ? 'ahead' : us < them ? 'behind' : 'level'
  }
  const led = (g: Game) => scoreline(g).some(([u, t]) => u > t)
  const trailed = (g: Game) => scoreline(g).some(([u, t]) => u < t)
  return [
    { label: 'Scored first', games: timed.filter((g) => g.goals![0]?.mine === true) },
    { label: 'Conceded first', games: timed.filter((g) => g.goals![0]?.mine === false) },
    { label: 'Goalless', games: games.filter((g) => g.gf + g.ga === 0) },
    { label: 'Ahead at half-time', games: games.filter((g) => ht(g) === 'ahead') },
    { label: 'Level at half-time', games: games.filter((g) => ht(g) === 'level') },
    { label: 'Behind at half-time', games: games.filter((g) => ht(g) === 'behind') },
    {
      label: 'Points dropped from a lead',
      games: timed.filter((g) => led(g) && g.result !== 'W'),
      hint: 'Games you led at some point and did not win.',
    },
    {
      label: 'Points won from behind',
      games: timed.filter((g) => trailed(g) && g.result !== 'L'),
      hint: 'Games you trailed at some point and did not lose.',
    },
  ]
}

export const BANDS = ['1–15', '16–30', '31–45+', '46–60', '61–75', '76–90+', 'Extra time']

/** Goals for and against in 15-minute blocks (added time counts in its half's last block). */
export function goalTiming(games: Game[]): { for: number[]; against: number[]; games: number } {
  const out = { for: BANDS.map(() => 0), against: BANDS.map(() => 0), games: 0 }
  for (const g of games) {
    if (!g.goals) continue
    out.games++
    for (const x of g.goals) {
      const m = x.minute
      const band =
        m <= 15 ? 0 : m <= 30 ? 1 : m <= 45 ? 2 : m <= 60 ? 3 : m <= 75 ? 4 : m <= 90 ? 5 : 6
      ;(x.mine ? out.for : out.against)[band]++
    }
  }
  return out
}

const xgOf = (t: TeamStats | null) => (t ? t.expected_goals : null)

/** Results set against the chances: wins on fewer chances, losses on more, and totals. */
export function xgVsResult(games: Game[]) {
  const withXg = games.filter((g) => xgOf(g.us) !== null && xgOf(g.them) !== null)
  const diff = (g: Game) => xgOf(g.us)! - xgOf(g.them)!
  const sum = (f: (g: Game) => number) => withXg.reduce((s, g) => s + f(g), 0)
  return {
    games: withXg,
    groups: [
      {
        label: 'Won with less xG',
        games: withXg.filter((g) => g.result === 'W' && diff(g) < 0),
        hint: 'Wins where the opponent made the better chances: results the tactic may not repeat.',
      },
      {
        label: 'Drew with more xG',
        games: withXg.filter((g) => g.result === 'D' && diff(g) > 0),
      },
      {
        label: 'Drew with less xG',
        games: withXg.filter((g) => g.result === 'D' && diff(g) < 0),
      },
      {
        label: 'Lost with more xG',
        games: withXg.filter((g) => g.result === 'L' && diff(g) > 0),
        hint: 'Losses where you made the better chances: finishing or bad luck more than the tactic.',
      },
    ] as Group[],
    goals: sum((g) => g.gf),
    xg: sum((g) => xgOf(g.us)!),
    conceded: sum((g) => g.ga),
    xga: sum((g) => xgOf(g.them)!),
  }
}

/** One team stat as a number for a game (null when the save has no report). */
export interface StatDef {
  label: string
  value: (g: Game) => number | null
  format: 'int' | 'dec' | 'pct'
  /** Higher is better for you. */
  good: boolean
}

const pctOf = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null)
const ours = (k: keyof TeamStats) => (g: Game) => (g.us ? Number(g.us[k]) : null)
const theirs = (k: keyof TeamStats) => (g: Game) => (g.them ? Number(g.them[k]) : null)

export const STATS: StatDef[] = [
  { label: 'Possession', value: ours('possession_percent'), format: 'pct', good: true },
  { label: 'Shots', value: ours('shots'), format: 'dec', good: true },
  { label: 'Shots on target', value: ours('shots_on_target'), format: 'dec', good: true },
  { label: 'xG', value: ours('expected_goals'), format: 'dec', good: true },
  { label: 'Clear-cut chances', value: ours('clear_cut_chances'), format: 'dec', good: true },
  { label: 'Long shots', value: ours('shots_outside_box'), format: 'dec', good: false },
  {
    label: 'Crosses completed',
    value: (g) => (g.us ? g.us.crosses_completed : null),
    format: 'dec',
    good: true,
  },
  {
    label: 'Pass completion',
    value: (g) => (g.us ? pctOf(g.us.passes_completed, g.us.passes_attempted) : null),
    format: 'pct',
    good: true,
  },
  { label: 'Final third passes', value: ours('final_third_passes'), format: 'dec', good: true },
  {
    label: 'Tackles won',
    value: (g) => (g.us ? pctOf(g.us.tackles_completed, g.us.tackles_attempted) : null),
    format: 'pct',
    good: true,
  },
  {
    label: 'Headers won',
    value: (g) => (g.us ? pctOf(g.us.headers_won, g.us.aerial_challenges_attempted) : null),
    format: 'pct',
    good: true,
  },
  { label: 'Distance (km)', value: ours('distance_km'), format: 'dec', good: true },
  { label: 'Fouls', value: ours('fouls_made'), format: 'dec', good: false },
  { label: 'Shots against', value: theirs('shots'), format: 'dec', good: false },
  { label: 'xG against', value: theirs('expected_goals'), format: 'dec', good: false },
  {
    label: 'Clear-cut chances against',
    value: theirs('clear_cut_chances'),
    format: 'dec',
    good: false,
  },
]

/** A stat's average over some games (null when none has it). */
export function average(games: Game[], stat: StatDef): number | null {
  const vals = games.map(stat.value).filter((v): v is number => v !== null && Number.isFinite(v))
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null
}

/** Rolling averages over the last `window` games, oldest first, and where the tactic changed. */
export function form(games: Game[], window = 5) {
  const list = [...games].sort((a, b) => a.date.localeCompare(b.date))
  let lastTactic: string | null = null
  return list.map((g, i) => {
    const last = list.slice(Math.max(0, i - window + 1), i + 1)
    const xg = last.filter((x) => x.us && x.them)
    const change = g.tacticId !== null && g.tacticId !== lastTactic
    if (g.tacticId !== null) lastTactic = g.tacticId
    return {
      game: g,
      ppg: ppg(last)!,
      xgDiff: xg.length
        ? xg.reduce((s, x) => s + x.us!.expected_goals - x.them!.expected_goals, 0) / xg.length
        : null,
      tacticChange: change && i > 0 ? g.tacticId : null,
    }
  })
}

export interface PlayerImpact {
  id: number | null
  name: string
  starts: Game[]
  /** Team points per game when he started, and in the other games. */
  ppgWith: number | null
  ppgWithout: number | null
  rating: number | null
  /** Average rating in each of your formations he started in. */
  byFormation: { formation: string; starts: number; rating: number }[]
}

/** Your players: the team's results with and without them in the XI, and their ratings. */
export function playerImpact(games: Game[]): PlayerImpact[] {
  const byId = new Map<
    string,
    { id: number | null; name: string; starts: Game[]; ratings: [string | null, number][] }
  >()
  for (const g of games)
    for (const p of g.players) {
      if (!p.start) continue
      const k = p.id != null ? String(p.id) : `n:${p.name}`
      const e = byId.get(k) ?? { id: p.id, name: p.name ?? '?', starts: [], ratings: [] }
      e.starts.push(g)
      if (p.rating) e.ratings.push([g.mine, p.rating])
      byId.set(k, e)
    }
  const withReports = games.filter((g) => g.players.length > 0)
  return [...byId.values()]
    .map((e) => {
      const started = new Set(e.starts)
      const forms = new Map<string, number[]>()
      for (const [f, r] of e.ratings) if (f) forms.set(f, [...(forms.get(f) ?? []), r])
      return {
        id: e.id,
        name: e.name,
        starts: e.starts,
        ppgWith: ppg(e.starts),
        ppgWithout: ppg(withReports.filter((g) => !started.has(g))),
        rating: e.ratings.length
          ? e.ratings.reduce((s, [, r]) => s + r, 0) / e.ratings.length
          : null,
        byFormation: [...forms.entries()]
          .map(([formation, rs]) => ({
            formation,
            starts: rs.length,
            rating: rs.reduce((a, b) => a + b, 0) / rs.length,
          }))
          .sort((a, b) => b.starts - a.starts),
      }
    })
    .sort((a, b) => b.starts.length - a.starts.length)
}
