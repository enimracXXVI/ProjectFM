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
function myGames(file: CompetitionsFile): MyGame[] {
  return file.competitions
    .flatMap((comp) => myFixtures(file, comp).map((f) => ({ f, comp })))
    .sort((a, b) => (a.f.date ?? '').localeCompare(b.f.date ?? ''))
}

interface SeasonSummary {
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
  const add = (
    uniqueId: number,
    name: string | null,
    m: { goals: number | null; assists: number | null; rating: number | null },
  ) => {
    const p = by.get(uniqueId) ?? {
      uniqueId,
      name: name ?? 'Unknown',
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
    by.set(uniqueId, p)
  }
  const seen = new Set<string>()
  for (const m of file.playerMatches) {
    if (m.uniqueId === null || m.club !== file.club || !counted.has(m.comp)) continue
    if (!m.minutes) continue
    seen.add(`${m.uniqueId}|${m.date}`)
    add(m.uniqueId, m.name, m)
  }
  // Match reports fill in games FM's per-match records miss
  for (const c of file.competitions) {
    if (!counted.has(c.id)) continue
    for (const f of c.fixtures) {
      if (f.home !== file.club && f.away !== file.club) continue
      const r = file.squads?.find(
        (s) => s.date === f.date && s.home === f.home && s.away === f.away,
      )
      const players = f.home === file.club ? r?.homePlayers : r?.awayPlayers
      for (const pl of players ?? []) {
        if (pl.id === null || (!pl.start && pl.on === null)) continue
        if (seen.has(`${pl.id}|${f.date}`)) continue
        seen.add(`${pl.id}|${f.date}`)
        add(pl.id, pl.name, pl)
      }
    }
  }
  return [...by.values()].map(({ rated, total, ...p }) => ({
    ...p,
    rating: rated ? total / rated : null,
  }))
}

export const ordinal = (n: number) =>
  n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'))
