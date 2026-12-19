import { figuresBetter, profileScores } from '../../world/profiles'
import { fmNation } from '../../import/save'
import { leagueName, levelOf, topLevel } from '../../world/leagues'
import { useBenchmarks, useCaHistory, useSeasonStats, useStatsSeasons } from '../../world/hooks'
import { caBase, caBaseText, caChoices, importMarks, latestSeason } from '../../world/caHistory'
import { useSaveConfig } from '../../lib/useSaveConfig'
import { regulars } from '../../world/regulars'
import { meets, profileLines } from '../../world/benchmarks'
import { seasonText } from '../../data/seasons'
import { METRICS, metricValue, statsIndex, type StatKind } from '../../world/stats'
import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { BOOL, NUM, SORT_LIST, TEXT, useUrlState, useUrlText, oneOf } from '../../lib/urlState'
import { useAddClick } from '../../lib/addClick'
import { positionText } from '../../lib/positionOrder'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { traitNames } from '../../data/traits'
import { attributeLabel } from '../../data/config'
import { overallScore, parsePositions, roleScore } from '../../lib/roleFit'
import { useWorld } from '../../world/hooks'
import { attributeSimilarity, performanceSimilarity } from '../../world/similar'
import { regionLookup, rowToPlayer, searchKey, type WorldRow } from '../../world/world'
import { byLastNameParts } from '../../lib/names'
import {
  PAGE,
  type SortCol,
  addMonths,
  type SortKey,
  defaultSort,
  nameParts,
} from '../world/shared'

/** World's filters, sorting and view, kept in the address (shareable, survives reloads). */
export function useWorldUrlState() {
  const [name, nameField] = useUrlText('q')
  // Phones: cards, or the table (scrolls both ways, header and names stay in place)
  const [layout, setLayout] = useUrlState<'cards' | 'table'>(
    'layout',
    'cards',
    oneOf({ cards: true, table: true }),
  )
  const [positions, setPositions] = useUrlState<string[]>('pos', [])
  const [traits, setTraits] = useUrlState<string[]>('traits', [])
  // Database players, or the ones the game made (newgens: IDs from Settings > FM codes up)
  const [newgens, setNewgens] = useUrlState('newgens', false, BOOL)
  // Players at women's clubs (their youth intakes): left out unless asked for
  const [women, setWomen] = useUrlState('women', false, BOOL)
  const [ageMin, ageMinField] = useUrlText('ageMin')
  const [ageMax, ageMaxField] = useUrlText('ageMax')
  const [regionId, setRegionId] = useUrlState('region', '', TEXT)
  const [nationList, setNationList] = useUrlState<string[]>('nations', [])
  const [clubList, setClubList] = useUrlState<string[]>('clubs', [])
  // Leagues list: strongest first, or by nation and name
  const [leagueSort, setLeagueSort] = useUrlState<'level' | 'az'>(
    'lsort',
    'level',
    oneOf({ level: true, az: true }),
  )
  const [roleId, setRoleId] = useUrlState('roleId', '', TEXT)
  const [caMin, caMinField] = useUrlText('caMin')
  const [paMin, paMinField] = useUrlText('paMin')
  // CA change since the end of last season: +10 gained at least 10, -10 lost at least 10
  const [caMove, caMoveField] = useUrlText('caMove')
  const [hideMine, setHideMine] = useUrlState('hideMine', true, BOOL)
  // Season stats of every player (latest season stored): rank by a figure, minimum minutes
  const [statKey, setStatKey] = useUrlState('stat', '', TEXT)
  const [profileId, setProfileId] = useUrlState('profile', '', TEXT)
  const [statKind, setStatKind] = useUrlState<StatKind>(
    'statKind',
    'overall',
    oneOf({ overall: true, league: true, cup: true, continental: true }),
  )
  // League and level: compare players across leagues of different strength
  const [leagues, setLeagues] = useUrlState<string[]>('leagues', [])
  // Extra table columns the user picks: attributes, hidden values, season stats
  const [cols, setCols] = useUrlState<string[]>('cols', [])
  const [minLevel, minLevelField] = useUrlText('minLevel')
  const [weigh, setWeigh] = useUrlState('weigh', false, BOOL)
  // Contract ending within so many months of the in-game date ('' any), free agents too
  const [expiring, setExpiring] = useUrlState<'' | '6' | '12' | '24'>(
    'expiring',
    '',
    oneOf({ '': true, '6': true, '12': true, '24': true }),
  )
  const [freeAgents, setFreeAgents] = useUrlState('free', true, BOOL)
  // Stronger foot: left or right (both as strong counts for either)
  const [foot, setFoot] = useUrlState<'' | 'left' | 'right'>(
    'foot',
    '',
    oneOf({ '': true, left: true, right: true }),
  )
  // Only players reaching every target of the profile ranked by (Settings › Stat profiles)
  const [targets, setTargets] = useUrlState('targets', false, BOOL)
  // Only players who did better than one (Unique ID) in the ranked stat profile: a higher
  // profile score, or better in at least so many of its figures
  const [better, setBetter] = useUrlState('better', 0, NUM)
  const [betterBy, setBetterBy] = useUrlState<'score' | 'figures'>(
    'betterBy',
    'score',
    oneOf({ score: true, figures: true }),
  )
  const [betterN, betterNField] = useUrlText('betterN')
  // Players in a club's reserve or youth teams: their stats come from youth games, so stat and
  // level rankings leave them out unless asked for
  const [youth, setYouth] = useUrlState('youth', false, BOOL)
  // Find similar (from a player's page): players like him, by attributes in the role or by
  // performances in the stat profile
  const [like, setLike] = useUrlState('like', 0, NUM)
  const [likeBy, setLikeBy] = useUrlState<'attrs' | 'stats'>(
    'likeBy',
    'attrs',
    oneOf({ attrs: true, stats: true }),
  )
  // Ranking by role: only players who can play one of the role's positions
  const [minMinutes, minMinutesField] = useUrlText('minMin')
  // Click a header: sort by it; Shift+click or double tap: sort by it next (1, 2, 3…)
  const [sorts, setSorts] = useUrlState<SortKey[]>('sort', [], SORT_LIST as never)
  const pick = useAddClick()
  const [exporting, setExporting] = useState(false)
  const [limit, setLimit] = useUrlState('shown', PAGE, NUM)
  // Ranking by a stat profile adds its figures as columns (can be switched off)
  const [autoCols, setAutoCols] = useUrlState('autoCols', true, BOOL)
  // Ranking by a role adds its key and preferred attributes as columns (can be switched off)
  const [roleCols, setRoleCols] = useUrlState('roleCols', true, BOOL)
  // Columns added by themselves that were unticked in Columns
  const [hiddenAuto, setHiddenAuto] = useUrlState<string[]>('hideCols', [])
  // Stat cells: the figure, or its percentile among the players listed
  const [cells, setCells] = useUrlState<'value' | 'pct'>(
    'cells',
    'value',
    oneOf({ value: true, pct: true }),
  )
  // The player shown beside the list (click a row)
  const [preview, setPreview] = useState<number | null>(null)

  return {
    name,
    nameField,
    layout,
    setLayout,
    positions,
    setPositions,
    traits,
    setTraits,
    newgens,
    setNewgens,
    women,
    setWomen,
    ageMin,
    ageMinField,
    ageMax,
    ageMaxField,
    regionId,
    setRegionId,
    nationList,
    setNationList,
    clubList,
    setClubList,
    leagueSort,
    setLeagueSort,
    roleId,
    setRoleId,
    caMin,
    caMinField,
    paMin,
    paMinField,
    caMove,
    caMoveField,
    hideMine,
    setHideMine,
    statKey,
    setStatKey,
    profileId,
    setProfileId,
    statKind,
    setStatKind,
    leagues,
    setLeagues,
    cols,
    setCols,
    minLevel,
    minLevelField,
    weigh,
    setWeigh,
    expiring,
    setExpiring,
    freeAgents,
    setFreeAgents,
    foot,
    setFoot,
    targets,
    setTargets,
    better,
    setBetter,
    betterBy,
    setBetterBy,
    betterN,
    betterNField,
    youth,
    setYouth,
    like,
    setLike,
    likeBy,
    setLikeBy,
    minMinutes,
    minMinutesField,
    sorts,
    setSorts,
    pick,
    exporting,
    setExporting,
    limit,
    setLimit,
    autoCols,
    setAutoCols,
    roleCols,
    setRoleCols,
    hiddenAuto,
    setHiddenAuto,
    cells,
    setCells,
    preview,
    setPreview,
  }
}

export type WorldUrlState = ReturnType<typeof useWorldUrlState>

/** What the World page shows, worked out from the filters: the players, their stats and scores, the columns. */
export function useWorldResults(
  s: WorldUrlState,
  ctx: {
    career: ReturnType<typeof useCurrentCareer>
    config: ReturnType<typeof useConfig>
    data: ReturnType<typeof useWorld>['data']
  },
) {
  const {
    name,
    positions,
    traits,
    newgens,
    women,
    ageMin,
    ageMax,
    regionId,
    nationList,
    clubList,
    leagueSort,
    roleId,
    caMin,
    paMin,
    caMove,
    hideMine,
    statKey,
    profileId,
    statKind,
    leagues,
    cols,
    setCols,
    minLevel,
    weigh,
    expiring,
    freeAgents,
    foot,
    targets,
    better,
    betterBy,
    betterN,
    youth,
    like,
    likeBy,
    minMinutes,
    sorts,
    autoCols,
    roleCols,
    hiddenAuto,
    setHiddenAuto,
    preview,
  } = s
  const { career, config, data } = ctx
  const filters = useDeferredValue({
    name,
    positions,
    traits,
    newgens,
    women,
    ageMin,
    ageMax,
    regionId,
    nationList,
    clubList,
    roleId,
    caMin,
    paMin,
    caMove,
    hideMine,
    statKey,
    profileId,
    statKind,
    minMinutes,
    leagues,
    minLevel,
    weigh,
    youth,
    expiring,
    freeAgents,
    foot,
    targets,
    better,
    betterBy,
    betterN,
    like,
    likeBy,
  })
  const { data: seasons } = useStatsSeasons(career.id)
  // CA swings: against the end of last season, or the start of this one (picked in CA / PA)
  const { data: caHistory } = useCaHistory(career.id)
  const [caSince, setCaSince] = useUrlState('caSince', '', TEXT)
  const caOptions = useMemo(() => caChoices(caHistory, latestSeason(caHistory)), [caHistory])
  const caThen = useMemo(
    () => (config.showHidden ? caBase(caHistory, latestSeason(caHistory), caSince) : null),
    [caHistory, config.showHidden, caSince],
  )
  const caSinceText = caThen ? caBaseText(caThen, seasonText) : ''
  // New players only: higher IDs than the highest one at an earlier import (the game numbers
  // the players it makes in order), e.g. youth intakes since the last import
  const [newSince, setNewSince] = useUrlState('newSince', '', TEXT)
  const worldDate = data?.file.meta.gameDate ?? null
  const newOptions = useMemo(
    () => importMarks(caHistory).filter((m) => !worldDate || m.date < worldDate),
    [caHistory, worldDate],
  )
  const newCut = newOptions.find((m) => m.date === newSince)?.maxId ?? null
  const caDiff = useCallback(
    (r: WorldRow): number | null => {
      const then = caThen?.ca.get(r[0])
      return then != null && r[9] != null ? r[9] - then : null
    },
    [caThen],
  )
  // Stats season: the newest stored unless one is picked (Filters > Stats and level)
  const [pickedSeason, setPickedSeason] = useUrlState<number | null>('statsSeason', null)
  const statsSeason =
    pickedSeason !== null && seasons?.includes(pickedSeason) ? pickedSeason : (seasons?.[0] ?? null)
  const wantStats = !!(
    preview !== null ||
    filters.statKey ||
    filters.minMinutes ||
    filters.profileId ||
    filters.better ||
    cols.some((c) => c.startsWith('s:')) ||
    (autoCols && !!filters.profileId)
  )
  const { data: statsFile, isPending: statsLoading } = useSeasonStats(
    career.id,
    wantStats ? statsSeason : null,
  )
  const stats = useMemo(
    () => (statsFile ? statsIndex(statsFile, filters.statKind) : null),
    [statsFile, filters.statKind],
  )
  const metric = METRICS.find((m) => m.key === filters.statKey) ?? null
  // The value of an extra column for a row
  const extraValue = useMemo(() => {
    const attrIdx = new Map((data?.file.attrs ?? []).map((a, i) => [a, i]))
    const hidIdx = new Map((data?.file.hidden ?? []).map((a, i) => [a, i]))
    return (row: WorldRow, col: string): number | null => {
      const [kind, key] = [col.slice(0, 1), col.slice(2)]
      if (kind === 'a') return row[15][attrIdx.get(key) ?? -1] || null
      if (kind === 'h') return row[16][hidIdx.get(key) ?? -1] || null
      return stats ? metricValue(stats.get(row[0]), key) : null
    }
  }, [data, stats])
  const colLabel = (col: string) => {
    const key = col.slice(2)
    if (col.startsWith('s:')) return METRICS.find((m) => m.key === key)?.label ?? key
    return config.attributes[key]?.abbr || attributeLabel(config, key)
  }
  const columnOptions = useMemo(
    () => [
      ...Object.keys(config.attributes)
        .filter((a) => data?.file.attrs.includes(a))
        .map((a) => ({
          value: `a:${a}`,
          label: attributeLabel(config, a),
          group: 'Attributes',
        })),
      ...(config.showHidden
        ? (data?.file.hidden ?? []).map((h) => ({ value: `h:${h}`, label: h, group: 'Hidden' }))
        : []),
      ...METRICS.map((m) => ({ value: `s:${m.key}`, label: m.label, group: `Stats · ${m.group}` })),
    ],
    [config, data],
  )
  const profile = config.statProfiles.find((p) => p.id === filters.profileId) ?? null
  // Columns shown: the profile's figures (when ranking by one), then the ones picked
  const rankRole = config.roles.find((r) => r.id === filters.roleId)
  // Columns that come by themselves: the role's attributes, the profile's figures
  const autoList = useMemo(
    () => [
      ...(roleCols && rankRole
        ? [...rankRole.key, ...rankRole.preferred].map((a) => `a:${a}`)
        : []),
      ...(autoCols && profile ? profile.metrics.map((m) => `s:${m.key}`) : []),
    ],
    [roleCols, rankRole, autoCols, profile],
  )
  const shownCols = useMemo(() => {
    const auto = autoList.filter((c) => !hiddenAuto.includes(c))
    return [...new Set([...auto, ...cols.filter((c) => !autoList.includes(c))])]
  }, [autoList, hiddenAuto, cols])
  // Ticking and unticking in Columns: an automatic column unticked is hidden, ticked again shown
  const setShownCols = (next: string[]) => {
    setHiddenAuto(autoList.filter((c) => !next.includes(c)))
    setCols(next.filter((c) => !autoList.includes(c)))
  }
  // Figures where lower is better (as the stat profiles mark them)
  const lowKeys = useMemo(
    () =>
      new Set(config.statProfiles.flatMap((p) => p.metrics.filter((m) => m.low).map((m) => m.key))),
    [config.statProfiles],
  )
  // The profile's benchmark lines (average and elite) and targets
  const {
    line: benchLine,
    source: benchSource,
    within,
    levelLeagues,
    myLeague,
  } = useBenchmarks(career.id)
  const { save: saveBench } = useSaveConfig('benchmarks')
  const targetChecks = useMemo(() => {
    if (!profile) return []
    const lines = profileLines(profile, config.benchmarks.groups, benchLine)
    return profile.metrics.flatMap((m, i) =>
      m.target ? [{ key: m.key, low: !!m.low, target: m.target, line: lines[i] }] : [],
    )
  }, [profile, config.benchmarks.groups, benchLine])
  // Who is a regular this season (his league's progress): the scale of every comparison
  const reg = useMemo(() => {
    if (!stats || !data) return null
    const leagueNow = new Map(data.file.rows.map((r) => [r[0], r[28] ?? null]))
    return regulars(stats, config.pizza.regularPct, statsFile, (id) => leagueNow.get(id), within)
  }, [stats, data, statsFile, config.pizza.regularPct, within])
  // Percentile scores against the regulars who play the profile's positions
  const profileScoreMap = useMemo(() => {
    if (!profile || !stats || !data || !reg) return null
    return profileScores(
      profile,
      data.file.rows.map((r) => ({ id: r[0], positions: r[7] })),
      stats,
      reg,
    )
  }, [profile, stats, data, reg])

  // The player to beat (Better than): his row, profile score (weighed like the others when
  // weighing by level) and stats, and how many figures a player must beat him in
  const betterThan = useCallback(
    (id: number, by: 'score' | 'figures', n: string, weighed: boolean, top: number) => {
      if (!id || !profile || !stats || !data) return null
      const row = data.file.rows.find((r) => r[0] === id)
      if (!row) return null
      const ps = profileScoreMap?.get(id)
      const level = levelOf(row, data.file.leagues, data.file.clubLevels)
      const score = ps
        ? weighed
          ? Math.round(ps.score * Math.min(1, (level?.level ?? 0) / top))
          : ps.score
        : null
      const total = profile.metrics.length
      const need = Math.max(1, Math.min(total, Number(n) || total))
      return { id, row, by, score, stats: stats.get(id), need, total }
    },
    [profile, stats, data, profileScoreMap],
  )
  const betterInfo = useMemo(
    () => betterThan(better, betterBy, betterN, weigh, data ? topLevel(data.file) : 100),
    [betterThan, better, betterBy, betterN, weigh, data],
  )
  const betterRow = betterInfo?.row ?? data?.file.rows.find((r) => r[0] === better) ?? null
  const betterScore = betterInfo?.score ?? null
  const betterNeed = betterInfo?.need ?? (Number(betterN) || profile?.metrics.length || 0)
  const regionOf = useMemo(() => regionLookup(config.regions), [config.regions])
  // Overall of every player (visible attributes only), worked out once per world file
  const overallOf = useMemo(() => {
    const map = new Map<number, number | null>()
    if (!data) return map
    for (const r of data.file.rows)
      map.set(r[0], overallScore(rowToPlayer(data.file, r).attributes, r[7], config.roleWeights))
    return map
  }, [data, config.roleWeights])
  const role = config.roles.find((r) => r.id === filters.roleId)
  // Traits the world's players have, by name (FM's numbers named in Settings > Player traits)
  const traitOptions = useMemo(() => {
    const bits = new Set<number>()
    for (const r of data?.file.rows ?? []) for (const b of r[20] ?? []) bits.add(b)
    return [...bits]
      .map((b) => ({ bit: String(b), name: traitNames(String(b), config.traitNames)[0] }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [data, config.traitNames])
  const nations = useMemo(
    () => [...new Set((data?.file.rows ?? []).map((r) => r[3]).filter(Boolean) as string[])].sort(),
    [data],
  )

  // Leagues the save keeps tables for, strongest first
  const leagueOptions = useMemo(() => {
    const list = Object.entries(data?.file.leagues ?? {}).map(([id, l]) => ({
      value: id,
      label: leagueName(id, l, config.competitions),
      group: l.nation != null ? fmNation(l.nation) : 'Other',
      detail: `level ${l.level ?? Math.round((l.rep ?? 0) / 100)}`,
      rep: l.level ?? (l.rep ?? 0) / 100,
    }))
    return leagueSort === 'level'
      ? list.sort((a, b) => b.rep - a.rep).map((o) => ({ ...o, group: undefined }))
      : list.sort((a, b) => a.label.localeCompare(b.label))
  }, [data, config.competitions, leagueSort])
  // Clubs, grouped by league (only the picked leagues' clubs when leagues are picked)
  const clubOptions = useMemo(() => {
    const clubs = new Map<number, { name: string; league: number | null; rep: number }>()
    for (const r of data?.file.rows ?? [])
      if (r[23] != null && !clubs.has(r[23]) && !(r[31] ?? 0))
        clubs.set(r[23], { name: r[5] ?? '?', league: r[28] ?? null, rep: r[27] ?? 0 })
    const picked = new Set(leagues)
    const leagueOf = (id: number | null) =>
      id == null
        ? 'No league'
        : leagueName(id, data?.file.leagues?.[String(id)], config.competitions)
    const leagueRep = (id: number | null) =>
      id == null
        ? -1
        : (data?.file.leagues?.[String(id)]?.level ?? data?.file.leagues?.[String(id)]?.rep ?? 0)
    return [...clubs]
      .filter(([, c]) => !picked.size || picked.has(String(c.league ?? '')))
      .sort(
        ([, a], [, b]) =>
          leagueRep(b.league) - leagueRep(a.league) ||
          leagueOf(a.league).localeCompare(leagueOf(b.league)) ||
          b.rep - a.rep,
      )
      .map(([id, c]) => ({ value: String(id), label: c.name, group: leagueOf(c.league) }))
  }, [data, leagues, config.competitions])
  const nationOptions = useMemo(() => nations.map((n) => ({ value: n, label: n })), [nations])

  const results = useMemo(() => {
    if (!data) return []
    const file = data.file
    const f = filters
    const q = searchKey(f.name.trim())
    const wantNations = new Set(f.nationList)
    const wantClubs = new Set(f.clubList)
    const amin = f.ageMin ? Number(f.ageMin) : null
    const amax = f.ageMax ? Number(f.ageMax) : null
    const cmin = config.showHidden && f.caMin ? Number(f.caMin) : null
    const pmin = config.showHidden && f.paMin ? Number(f.paMin) : null
    const move = caThen && f.caMove && Number(f.caMove) ? Number(f.caMove) : null
    const wanted = new Set(f.positions.map(positionText))
    const wantedTraits = f.traits.map(Number)
    const newgenMin = config.fmCodes.newgenMinId || 2002000000
    const myClub = file.meta.myClub

    const minMin = f.minMinutes ? Number(f.minMinutes) : null
    const lvlMin = f.minLevel ? Number(f.minLevel) : null
    const top = topLevel(file)
    // Contracts ending by this date (the in-game date plus the months picked)
    const gameDate = file.meta.gameDate ?? null
    const expiryBy = f.expiring && gameDate ? addMonths(gameDate, Number(f.expiring)) : null
    const out: {
      row: WorldRow
      score: number | null
      stat: number | null
      level: ReturnType<typeof levelOf>
      prof: number | null
      like: number | null
      ovr: number | null
    }[] = []
    // Ranking by stats, a stat profile or level: first-team players only unless asked for
    const ranking = !!(f.statKey || f.profileId || f.weigh)
    const beat = betterThan(f.better, f.betterBy, f.betterN, f.weigh, top)
    for (const r of file.rows) {
      if (f.like && r[0] === f.like) continue
      if (f.hideMine && r[5] && r[5] === myClub) continue
      // Players at women's clubs only when asked for
      if (!f.women && r[30] === 1) continue
      if (ranking && !f.youth && (r[31] ?? 0) > 0) continue
      if (amin !== null && (r[2] ?? 0) < amin) continue
      if (amax !== null && (r[2] ?? 99) > amax) continue
      if (cmin !== null && (r[9] ?? 0) < cmin) continue
      if (pmin !== null && (r[10] ?? 0) < pmin) continue
      if (move !== null) {
        const d = caDiff(r)
        if (d === null || (move > 0 ? d < move : d > move)) continue
      }
      if (wantNations.size && !wantNations.has(r[3] ?? '') && !wantNations.has(r[4] ?? '')) continue
      if (f.regionId && regionOf(r[3]) !== f.regionId) continue
      if (q && !searchKey(r[1]).includes(q)) continue
      if (wantClubs.size && !wantClubs.has(String(r[23] ?? ''))) continue
      if (wanted.size && !parsePositions(r[7]).some((p) => wanted.has(p))) continue
      if (wantedTraits.length && !wantedTraits.every((b) => r[20]?.includes(b))) continue
      if (f.newgens && r[0] < newgenMin) continue
      if (newCut !== null && (r[0] <= newCut || r[0] < newgenMin)) continue
      if (minMin !== null && stats && (stats.get(r[0])?.minutes ?? 0) < minMin) continue
      if (f.leagues.length && !f.leagues.includes(String(r[28] ?? ''))) continue
      // Free agents have no club (and so no contract); players at a club need an end date
      if (expiryBy && !(r[5] ? !!r[13] && r[13] <= expiryBy : f.freeAgents)) continue
      if (f.foot) {
        const [left, right] = [r[21] ?? 0, r[22] ?? 0]
        if (!left && !right) continue
        if (f.foot === 'left' ? left < right : right < left) continue
      }
      const level = levelOf(r, file.leagues, file.clubLevels)
      if (lvlMin !== null && (level?.level ?? 0) < lvlMin) continue
      const stat = metric && stats ? metricValue(stats.get(r[0]), metric.key) : null
      // A stat profile only ranks the players it compares
      const ps = profileScoreMap ? profileScoreMap.get(r[0]) : undefined
      if (profileScoreMap && !ps) continue
      if (
        f.targets &&
        targetChecks.length &&
        !targetChecks.every(
          (t) =>
            // A figure the source has no line for cannot be checked: it does not count
            !t.line ||
            meets(stats ? metricValue(stats.get(r[0]), t.key) : null, t.line, t.target, t.low),
        )
      )
        continue
      if (beat && profile && stats) {
        if (r[0] === beat.id) continue
        if (beat.by === 'score') {
          const mine = ps
            ? f.weigh
              ? Math.round(ps.score * Math.min(1, (level?.level ?? 0) / top))
              : ps.score
            : null
          if (mine === null || beat.score === null || mine <= beat.score) continue
        } else if (figuresBetter(profile, stats.get(r[0]), beat.stats) < beat.need) continue
      }
      const factor = Math.min(1, (level?.level ?? 0) / top)
      out.push({
        prof: ps ? (f.weigh ? Math.round(ps.score * factor) : ps.score) : null,
        row: r,
        score: null,
        // Weighed: the figure times the player's level against the strongest league's
        stat: f.weigh && stat !== null ? stat * Math.min(1, (level?.level ?? 0) / top) : stat,
        level,
        like: null,
        ovr: overallOf.get(r[0]) ?? null,
      })
    }
    if (role) {
      for (const o of out) {
        const score = roleScore(rowToPlayer(file, o.row).attributes, role, config.roleWeights)
        o.score =
          f.weigh && score !== null
            ? Math.round(score * Math.min(1, (o.level?.level ?? 0) / top))
            : score
      }
    }
    // Find similar: attributes in the role, or performances in the stat profile
    const likeRow = f.like ? file.rows.find((r) => r[0] === f.like) : undefined
    if (likeRow && f.likeBy === 'attrs' && role) {
      const mine = rowToPlayer(file, likeRow).attributes
      const myScore = roleScore(mine, role, config.roleWeights)
      for (const o of out) {
        const theirs = rowToPlayer(file, o.row).attributes
        o.like = attributeSimilarity(mine, theirs, role, {
          target: myScore,
          other: roleScore(theirs, role, config.roleWeights),
        })
      }
    }
    const likeParts = f.like ? profileScoreMap?.get(f.like)?.parts : undefined
    if (likeParts && f.likeBy === 'stats')
      for (const o of out) {
        const parts = profileScoreMap?.get(o.row[0])?.parts
        o.like = parts ? performanceSimilarity(likeParts, parts) : null
      }
    const keys = sorts.length ? sorts : [defaultSort(profile, metric, role, f.like)]
    const val = (o: (typeof out)[number], col: SortCol): number | string | null =>
      col.includes(':')
        ? extraValue(o.row, col)
        : col === 'name'
          ? o.row[1]
          : col === 'age'
            ? o.row[2]
            : col === 'like'
              ? o.like
              : col === 'ovr'
                ? o.ovr
                : col === 'profile'
                  ? o.prof
                  : col === 'level'
                    ? (o.level?.level ?? null)
                    : col === 'stat'
                      ? o.stat
                      : col === 'role'
                        ? o.score
                        : col === 'ca'
                          ? o.row[9]
                          : col === 'pa'
                            ? o.row[10]
                            : col === 'cad'
                              ? caDiff(o.row)
                              : o.row[11]
    const compare = (a: (typeof out)[number], b: (typeof out)[number], { col, asc }: SortKey) => {
      if (col === 'name')
        return asc
          ? byLastNameParts(nameParts(a.row), nameParts(b.row))
          : byLastNameParts(nameParts(b.row), nameParts(a.row))
      const [x, y] = [val(a, col), val(b, col)]
      if (x === y) return 0
      if (x === null) return 1
      if (y === null) return -1
      const d =
        typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return asc ? d : -d
    }
    return out.sort((a, b) => {
      for (const k of keys) {
        const d = compare(a, b, k)
        if (d) return d
      }
      return 0
    })
  }, [
    data,
    overallOf,
    filters,
    caThen,
    caDiff,
    role,
    config.roleWeights,
    config.showHidden,
    config.fmCodes.newgenMinId,
    newCut,
    regionOf,
    sorts,
    stats,
    metric,
    profileScoreMap,
    profile,
    extraValue,
    targetChecks,
    betterThan,
  ])

  // Each stat column's percentile among the regulars listed
  const pctOf = useMemo(() => {
    if (!stats || !reg) return null
    const pool = results.filter((o) => reg.isRegular(o.row[0]))
    const sorted = new Map<string, number[]>()
    for (const c of shownCols) {
      if (!c.startsWith('s:')) continue
      sorted.set(
        c,
        pool
          .map((o) => metricValue(stats.get(o.row[0]), c.slice(2)))
          .filter((v): v is number => v !== null)
          .sort((a, b) => a - b),
      )
    }
    return (col: string, v: number): number | null => {
      const list = sorted.get(col)
      if (!list?.length) return null
      let lo = 0
      let hi = list.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (list[mid] < v) lo = mid + 1
        else hi = mid
      }
      let end = lo
      while (end < list.length && list[end] === v) end++
      const pct = Math.round(((lo + (end - lo) / 2) / list.length) * 100)
      return lowKeys.has(col.slice(2)) ? 100 - pct : pct
    }
  }, [stats, reg, results, shownCols, lowKeys])
  return {
    filters,
    seasons,
    caHistory,
    caSince,
    setCaSince,
    caOptions,
    newSince: newCut !== null ? newSince : '',
    setNewSince,
    newOptions,
    caThen,
    caSinceText,
    caDiff,
    pickedSeason,
    setPickedSeason,
    statsSeason,
    wantStats,
    statsFile,
    statsLoading,
    stats,
    metric,
    extraValue,
    colLabel,
    columnOptions,
    profile,
    rankRole,
    autoList,
    shownCols,
    setShownCols,
    lowKeys,
    benchLine,
    benchSource,
    within,
    levelLeagues,
    myLeague,
    saveBench,
    targetChecks,
    reg,
    profileScoreMap,
    betterThan,
    betterInfo,
    betterRow,
    betterScore,
    betterNeed,
    regionOf,
    role,
    traitOptions,
    nations,
    leagueOptions,
    clubOptions,
    nationOptions,
    results,
    pctOf,
  }
}

export type WorldResults = ReturnType<typeof useWorldResults>
