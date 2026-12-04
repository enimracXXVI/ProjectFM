/** The managed club's season at a glance (Dashboard): games, form, league place, top players. */
import type { AppConfig } from '../data/config'
import { leagueTable, type TableRow } from './league'
import type { CompetitionsFile, Fixture, SaveCompetition } from './types'
import { compInfo, myFixtures, resultFor } from './view'

export interface MyGame {
  f: Fixture
  comp: SaveCompetition
}

/** Every game of the club this season, all competitions, by date. */
export function myGames(file: CompetitionsFile): MyGame[] {
  return file.competitions
    .flatMap((comp) => myFixtures(file, comp).map((f) => ({ f, comp })))
    .sort((a, b) => (a.f.date ?? '').localeCompare(b.f.date ?? ''))
}

export interface SeasonSummary {
  last: MyGame[]
  next: MyGame | null
  league: { comp: SaveCompetition; row: TableRow; clubs: number } | null
  record: { W: number; D: number; L: number; gf: number; ga: number }
}

export function seasonSummary(file: CompetitionsFile, config: AppConfig): SeasonSummary {
  // Friendlies are not part of the season's record
  const games = myGames(file).filter(({ comp }) => compInfo(config, comp)?.kind !== 'friendlies')
  const played = games.filter(({ f }) => f.played)
  const record = { W: 0, D: 0, L: 0, gf: 0, ga: 0 }
  for (const { f } of played) {
    const r = resultFor(f, file.club)
    if (r) record[r]++
    const home = f.home === file.club
    record.gf += (home ? f.hg : f.ag) ?? 0
    record.ga += (home ? f.ag : f.hg) ?? 0
  }
  const leagueComp = file.competitions.find((c) => compInfo(config, c)?.kind === 'league')
  const table = leagueComp ? leagueTable(leagueComp.fixtures) : []
  const row = table.find((r) => r.club === file.club)
  return {
    last: played.slice(-5),
    next: games.find(({ f }) => !f.played) ?? null,
    league: leagueComp && row ? { comp: leagueComp, row, clubs: table.length } : null,
    record,
  }
}

export interface PlayerSeason {
  uniqueId: number
  name: string
  apps: number
  goals: number
  assists: number
  rating: number | null
}

/** The club's players this season from their match lines (friendlies left out). */
export function playerSeasons(file: CompetitionsFile, config: AppConfig): PlayerSeason[] {
  const counted = new Set(
    file.competitions.filter((c) => compInfo(config, c)?.kind !== 'friendlies').map((c) => c.id),
  )
  const by = new Map<number, PlayerSeason & { rated: number; total: number }>()
  for (const m of file.playerMatches) {
    if (m.uniqueId === null || m.club !== file.club || !counted.has(m.comp)) continue
    if (!m.minutes) continue
    const p = by.get(m.uniqueId) ?? {
      uniqueId: m.uniqueId,
      name: m.name ?? 'Unknown',
      apps: 0,
      goals: 0,
      assists: 0,
      rating: null,
      rated: 0,
      total: 0,
    }
    p.apps++
    p.goals += m.goals ?? 0
    p.assists += m.assists ?? 0
    if (m.rating) {
      p.rated++
      p.total += m.rating
    }
    by.set(m.uniqueId, p)
  }
  return [...by.values()].map(({ rated, total, ...p }) => ({
    ...p,
    rating: rated ? total / rated : null,
  }))
}

export const ordinal = (n: number) =>
  n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'))
