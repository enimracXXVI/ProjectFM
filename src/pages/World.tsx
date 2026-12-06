import { clsx } from 'clsx'
import { CopyName } from '../components/CopyName'
import { figuresBetter, profileFitsRole, profileScores } from '../world/profiles'
import { PickList } from '../components/PickList'
import { CheckList } from '../components/CheckList'
import { fmNation } from '../import/save'
import { leagueName, levelOf, topLevel } from '../world/leagues'
import { useBenchmarks, useCaHistory, useSeasonStats, useStatsSeasons } from '../world/hooks'
import { caBase, caBaseText, caChoices, latestSeason } from '../world/caHistory'
import { CaChange } from '../components/CaSwings'
import { useSaveConfig } from '../lib/useSaveConfig'
import { InfoTip } from '../components/ChartFrame'
import { MobileOptions } from '../components/MobileOptions'
import { regulars } from '../world/regulars'
import { PlayerCard } from '../components/PlayerCard'
import { SOURCE_NAMES, meets, profileLines } from '../world/benchmarks'
import { seasonText } from '../data/seasons'
import { isoDate } from '../lib/format'
import {
  METRICS,
  STAT_KINDS,
  formatMetric,
  metricValue,
  statsIndex,
  type StatKind,
} from '../world/stats'
import { ClubCrest, Face, Flag } from '../components/Pictures'
import { PositionPills } from '../components/PositionPills'
import { ChevronDown, ChevronUp, Download } from 'lucide-react'
import { downloadCsv, toCsv } from '../lib/csv'
import { loadSeasonStats } from '../world/storage'
import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { SearchInput } from '../components/TextInput'
import { BOOL, NUM, SORT_LIST, TEXT, useUrlState, useUrlText } from '../lib/urlState'
import { useAddClick } from '../lib/addClick'
import { PositionChips } from '../components/PositionChips'
import {
  BarButton,
  FilterChips,
  type FilterDef,
  MenuToggle,
  Popover,
  Segmented,
} from '../components/filters/FilterBar'
import { ColumnSets } from '../components/world/ColumnSets'
import { PlayerPreview } from '../components/world/PlayerPreview'
import { positionCode, positionText } from '../lib/positionOrder'
import { Link } from 'react-router-dom'
import { PageHeader, Placeholder } from '../components/ui'
import { useCurrentCareer } from '../lib/career'
import { usePlayers } from '../data/hooks'
import { useConfig } from '../lib/config'
import { traitNames } from '../data/traits'
import { attributeLabel } from '../data/config'
import { attrColor, scoreTextColor } from '../lib/attributes'
import { parsePositions, roleScore, scoreColor } from '../lib/roleFit'
import { useWorld } from '../world/hooks'
import { EUR_PER_GBP, eur } from '../lib/money'
import { attributeSimilarity, performanceSimilarity } from '../world/similar'
import { regionLookup, rowToPlayer, searchKey, type WorldRow } from '../world/world'
import { byLastNameParts, type NameParts } from '../lib/names'

const PAGE = 100

const input = 'min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-base md:text-sm'

type SortCol =
  | 'name'
  | 'age'
  | 'role'
  | 'ca'
  | 'pa'
  /** CA change since the end of an earlier season */
  | 'cad'
  | 'value'
  | 'stat'
  | 'level'
  | 'profile'
  /** Find similar: how close to the player picked */
  | 'like'
  /** Extra columns: an attribute (a:), a hidden value (h:) or a season stat (s:). */
  | `${'a' | 'h' | 's'}:${string}`

const EXPIRY_TEXT: Record<string, string> = { '6': '6 months', '12': '1 year', '24': '2 years' }

/** "2026-08-23" plus some months, as the same kind of date. */
function addMonths(iso: string, months: number) {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + months)
  return d.toISOString().slice(0, 10)
}

export function World() {
  const career = useCurrentCareer()
  const { data: squadPlayers } = usePlayers(career.id)
  const mySquad = (squadPlayers ?? [])
    .filter((p) => p.in_squad && p.fm_uid != null)
    .sort((a, b) => a.name.localeCompare(b.name))
  const config = useConfig()
  const { data, isPending, error } = useWorld(career.id)

  const [name, nameField] = useUrlText('q')
  // Phones: cards, or the table (scrolls both ways, header and names stay in place)
  const [layout, setLayout] = useUrlState<'cards' | 'table'>('layout', 'cards', TEXT as never)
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
  const [leagueSort, setLeagueSort] = useUrlState<'level' | 'az'>('lsort', 'level', TEXT as never)
  const [roleId, setRoleId] = useUrlState('roleId', '', TEXT)
  const [caMin, caMinField] = useUrlText('caMin')
  const [paMin, paMinField] = useUrlText('paMin')
  // CA change since the end of last season: +10 gained at least 10, -10 lost at least 10
  const [caMove, caMoveField] = useUrlText('caMove')
  const [hideMine, setHideMine] = useUrlState('hideMine', true, BOOL)
  // Season stats of every player (latest season stored): rank by a figure, minimum minutes
  const [statKey, setStatKey] = useUrlState('stat', '', TEXT)
  const [profileId, setProfileId] = useUrlState('profile', '', TEXT)
  const [statKind, setStatKind] = useUrlState<StatKind>('statKind', 'overall', TEXT as never)
  // League and level: compare players across leagues of different strength
  const [leagues, setLeagues] = useUrlState<string[]>('leagues', [])
  // Extra table columns the user picks: attributes, hidden values, season stats
  const [cols, setCols] = useUrlState<string[]>('cols', [])
  const [minLevel, minLevelField] = useUrlText('minLevel')
  const [weigh, setWeigh] = useUrlState('weigh', false, BOOL)
  // Contract ending within so many months of the in-game date ('' any), free agents too
  const [expiring, setExpiring] = useUrlState<'' | '6' | '12' | '24'>('expiring', '', TEXT as never)
  const [freeAgents, setFreeAgents] = useUrlState('free', true, BOOL)
  // Only players reaching every target of the profile ranked by (Settings › Stat profiles)
  const [targets, setTargets] = useUrlState('targets', false, BOOL)
  // Only players who did better than one (Unique ID) in the ranked stat profile: a higher
  // profile score, or better in at least so many of its figures
  const [better, setBetter] = useUrlState('better', 0, NUM)
  const [betterBy, setBetterBy] = useUrlState<'score' | 'figures'>(
    'betterBy',
    'score',
    TEXT as never,
  )
  const [betterN, betterNField] = useUrlText('betterN')
  // Players in a club's reserve or youth teams: their stats come from youth games, so stat and
  // level rankings leave them out unless asked for
  const [youth, setYouth] = useUrlState('youth', false, BOOL)
  // Find similar (from a player's page): players like him, by attributes in the role or by
  // performances in the stat profile
  const [like, setLike] = useUrlState('like', 0, NUM)
  const [likeBy, setLikeBy] = useUrlState<'attrs' | 'stats'>('likeBy', 'attrs', TEXT as never)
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
  const [cells, setCells] = useUrlState<'value' | 'pct'>('cells', 'value', TEXT as never)
  // The player shown beside the list (click a row)
  const [preview, setPreview] = useState<number | null>(null)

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
      if (minMin !== null && stats && (stats.get(r[0])?.minutes ?? 0) < minMin) continue
      if (f.leagues.length && !f.leagues.includes(String(r[28] ?? ''))) continue
      // Free agents have no club (and so no contract); players at a club need an end date
      if (expiryBy && !(r[5] ? !!r[13] && r[13] <= expiryBy : f.freeAgents)) continue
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
    filters,
    caThen,
    caDiff,
    role,
    config.roleWeights,
    config.showHidden,
    config.fmCodes.newgenMinId,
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

  if (isPending)
    return (
      <>
        <PageHeader title="World" />
        <Placeholder>Opening the world database…</Placeholder>
      </>
    )
  if (error) return <Placeholder>{error.message}</Placeholder>
  if (!data)
    return (
      <>
        <PageHeader title="World" />
        <Placeholder>
          No world database yet.{' '}
          <Link to="/import" className="text-accent underline">
            Import your FM save
          </Link>{' '}
          to fill it with every player.
        </Placeholder>
      </>
    )

  const keys = sorts.length ? sorts : [defaultSort(profile, metric, role, like)]
  const toggleSort = (col: SortCol, shift = false) =>
    setSorts(
      pick(
        `sort:${col}`,
        shift,
        keys,
        (base) =>
          base.length === 1 && base[0].col === col
            ? [{ col, asc: !base[0].asc }]
            : [{ col, asc: col === 'name' }],
        (base) =>
          base.some((k) => k.col === col)
            ? base.map((k) => (k.col === col ? { col, asc: !k.asc } : k))
            : [...base, { col, asc: col === 'name' }],
      ),
    )
  const sortIcon = (col: SortCol) => {
    const i = keys.findIndex((k) => k.col === col)
    return i < 0
      ? null
      : { Icon: keys[i].asc ? ChevronUp : ChevronDown, order: keys.length > 1 ? i + 1 : null }
  }

  // Every matching player (not only the ones shown) with all season stats, for Excel
  const exportCsv = async () => {
    setExporting(true)
    try {
      const file =
        statsFile ?? (statsSeason !== null ? await loadSeasonStats(career.id, statsSeason) : null)
      const index = file ? statsIndex(file, filters.statKind) : null
      const header = [
        'Name',
        'Age',
        'Nation',
        'Club',
        'League',
        'Positions',
        'Women',
        'Youth/reserve team',
        ...(config.showHidden ? ['CA', 'PA'] : []),
        'Value (€)',
        'Wage (€ p/a)',
        'Expires',
        ...(role ? [role.name] : []),
        ...(profile ? [profile.name] : []),
        ...(metric ? [`${metric.label} (ranked)`] : []),
        ...(index ? METRICS.map((m) => m.label) : []),
      ]
      const rows = results.map((o) => {
        const r = o.row
        const s = index?.get(r[0])
        return [
          r[1],
          r[2],
          r[3],
          r[5],
          leagueText(r),
          r[7],
          r[30] === 1 ? 'Yes' : '',
          (r[31] ?? 0) > 0 ? 'Yes' : '',
          ...(config.showHidden ? [r[9], r[10]] : []),
          r[11] != null ? Math.round(r[11] * EUR_PER_GBP) : null,
          r[12] != null ? Math.round(r[12] * 52 * EUR_PER_GBP) : null,
          r[13],
          ...(role ? [o.score] : []),
          ...(profile ? [o.prof] : []),
          ...(metric ? [o.stat] : []),
          ...(index ? METRICS.map((m) => (s ? metricValue(s, m.key) : null)) : []),
        ]
      })
      const season =
        file && statsSeason !== null ? `-${seasonText(statsSeason).replace('/', '-')}` : ''
      downloadCsv(`world${season}.csv`, toCsv(header, rows, config.csv))
    } finally {
      setExporting(false)
    }
  }

  // Picking a role: its positions become the Position filter, and its stat profile (when one
  // fits and none is picked) the profile ranked by
  const pickRole = (id: string) => {
    setRoleId(id)
    setSorts([])
    setHiddenAuto([])
    const r = config.roles.find((x) => x.id === id)
    if (!r) return
    if (r.positions.length) setPositions(r.positions.map(positionCode))
    if (!profileId) {
      const fit = config.statProfiles.find((p) => profileFitsRole(p, r.name))
      if (fit) setProfileId(fit.id)
    }
  }

  // Filters: each with its chip summary, how to clear it, and its editor
  const numBox =
    'min-h-10 w-20 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm'
  const benchSet = config.benchmarks
  const levelNames = levelLeagues.map((id) =>
    leagueName(id, data.file.leagues?.[String(id)], config.competitions),
  )
  const compareDef: FilterDef = {
    id: 'compare',
    label: 'Compare with',
    active: benchSet.scope === 'level',
    summary: `Your league's level${myLeague !== null && levelNames[0] ? ` (${levelNames[0]})` : ''}`,
    clear: () => saveBench.mutate({ ...benchSet, scope: 'top' }),
    editor: (
      <div className="grid gap-3 text-sm">
        <span className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Compare performances with"
            value={benchSet.scope}
            onChange={(scope) => saveBench.mutate({ ...benchSet, scope })}
            options={[
              ['top', 'Top leagues'],
              ['level', "Your league's level"],
            ]}
          />
          <InfoTip
            label="About comparing"
            text={`Who sets the scale for percentiles, profile scores and pizzas, and where the average and elite lines come from, for the whole app. Top leagues: the ${benchSet.topLeagues} strongest leagues (lines from ${SOURCE_NAMES.pdf} or worked out from your save). Your league's level: the ${benchSet.topLeagues} leagues closest in level to yours, lines worked out from your save, for lower-league saves (the number of leagues is in Settings › Benchmarks).`}
          />
        </span>
        {benchSet.scope === 'top' ? (
          <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
            Lines from
            <Segmented
              label="Benchmark lines from"
              value={benchSet.source}
              onChange={(source) => saveBench.mutate({ ...benchSet, source })}
              options={[
                ['pdf', SOURCE_NAMES.pdf],
                ['world', SOURCE_NAMES.world],
              ]}
            />
          </span>
        ) : levelNames.length ? (
          <p className="text-xs text-muted">
            {levelNames[0]} and the {levelNames.length - 1} leagues closest to it in level:{' '}
            {levelNames.slice(1).join(', ')}.
          </p>
        ) : (
          <p className="text-xs text-amber-300">
            Your club&apos;s league has no level in this save: comparing with everyone.
          </p>
        )}
        {saveBench.isPending && <span className="text-xs text-muted">Saving…</span>}
        {saveBench.error && (
          <span className="text-xs text-red-400">Not saved: {saveBench.error.message}</span>
        )}
      </div>
    ),
  }
  // Find similar: the player picked, and what is compared
  const likeRow = like ? (data.file.rows.find((r) => r[0] === like) ?? null) : null
  const likeName = likeRow?.[1] ?? 'a player'
  const likeHas = likeBy === 'attrs' ? !!role : !!profileScoreMap?.get(like)
  const likeDef: FilterDef = {
    id: 'like',
    label: 'Similar to',
    active: !!like,
    summary: `${likeName} · ${likeBy === 'attrs' ? (role?.name ?? 'attributes') : (profile?.name ?? 'performances')}`,
    clear: () => {
      setLike(0)
      setSorts([])
    },
    editor: (
      <span className="grid gap-2 text-xs text-muted">
        {!like ? (
          'Open a player and press Find similar.'
        ) : (
          <>
            <span className="flex flex-wrap items-center gap-2">
              <Segmented
                label="Similar in"
                value={likeBy}
                onChange={(v) => {
                  setLikeBy(v)
                  setSorts([])
                }}
                options={[
                  ['attrs', 'Attributes'],
                  ['stats', 'Performances'],
                ]}
              />
              <InfoTip
                label="About similar"
                text="Attributes: the role's key attributes (counting double) and preferred ones, plus how close the role ratings are; the role is the one picked in Rank. Performances: the stat profile's figures as percentiles this season, compared figure by figure; the profile is the one picked in Rank. 100 is the same player; the list is sorted by it. Position, age and the other filters still apply."
              />
            </span>
            {likeBy === 'attrs'
              ? role
                ? `${likeName} in ${role.name}: key and preferred attributes, and rating.`
                : 'Pick a role in Rank: its attributes are compared.'
              : !profile
                ? 'Pick a stat profile in Rank: its figures are compared.'
                : likeHas
                  ? `${likeName}'s ${profile.name} figures this season.`
                  : `${likeName} has no ${profile.name} figures this season (not enough minutes, or not in its positions): compare attributes.`}
          </>
        )}
      </span>
    ),
  }
  const filterDefs: FilterDef[] = [
    ...(like ? [likeDef] : []),
    compareDef,
    {
      id: 'pos',
      label: 'Position',
      active: positions.length > 0,
      summary: positions.join(', '),
      clear: () => setPositions([]),
      editor: (
        <PositionChips codes={config.positionOrder} value={positions} onChange={setPositions} />
      ),
      wide: true,
    },
    {
      id: 'age',
      label: 'Age',
      active: !!(ageMin || ageMax),
      summary: ageMin && ageMax ? `${ageMin}–${ageMax}` : ageMin ? `${ageMin}+` : `up to ${ageMax}`,
      clear: () => (ageMinField.onSearch(''), ageMaxField.onSearch('')),
      editor: (
        <span className="flex items-center gap-2 text-sm text-muted">
          <SearchInput
            inputMode="numeric"
            maxLength={2}
            placeholder="from"
            {...ageMinField}
            className={numBox}
          />
          –
          <SearchInput
            inputMode="numeric"
            maxLength={2}
            placeholder="to"
            {...ageMaxField}
            className={numBox}
          />
          <span className="text-xs">Enter to apply</span>
        </span>
      ),
    },
    {
      id: 'nation',
      label: 'Nationality',
      active: nationList.length > 0,
      summary: nationList.length > 2 ? `${nationList.length} nations` : nationList.join(', '),
      clear: () => setNationList([]),
      editor: (
        <CheckList
          inline
          value={nationList}
          placeholder="Nations"
          onChange={setNationList}
          options={nationOptions}
        />
      ),
    },
    {
      id: 'region',
      label: 'Region',
      active: !!regionId,
      summary: config.regions.find((r) => r.id === regionId)?.name ?? regionId,
      clear: () => setRegionId(''),
      editor: (
        <select value={regionId} onChange={(e) => setRegionId(e.target.value)} className={input}>
          <option value="">Any region</option>
          {config.regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      ),
    },
    {
      id: 'league',
      label: 'League',
      active: leagues.length > 0,
      summary:
        leagues.length > 2
          ? `${leagues.length} leagues`
          : leagues.map((l) => leagueOptions.find((o) => o.value === l)?.label ?? l).join(', '),
      clear: () => setLeagues([]),
      editor: (
        <CheckList
          inline
          value={leagues}
          placeholder="Leagues"
          onChange={setLeagues}
          options={leagueOptions}
          tools={
            <Segmented
              label="Sort leagues"
              value={leagueSort}
              onChange={setLeagueSort}
              options={[
                ['level', 'Level'],
                ['az', 'A–Z'],
              ]}
            />
          }
        />
      ),
      wide: true,
    },
    {
      id: 'club',
      label: 'Club',
      active: clubList.length > 0,
      summary:
        clubList.length > 2
          ? `${clubList.length} clubs`
          : clubList.map((c) => clubOptions.find((o) => o.value === c)?.label ?? c).join(', '),
      clear: () => setClubList([]),
      editor: (
        <CheckList
          inline
          value={clubList}
          placeholder={leagues.length ? 'Clubs in the leagues picked' : 'Clubs'}
          onChange={setClubList}
          options={clubOptions}
        />
      ),
      wide: true,
    },
    {
      id: 'level',
      label: 'Level',
      active: !!minLevel,
      summary: `${minLevel}+`,
      clear: () => minLevelField.onSearch(''),
      editor: (
        <span className="grid gap-1 text-xs text-muted">
          <SearchInput
            inputMode="numeric"
            maxLength={3}
            placeholder="from"
            {...minLevelField}
            className={numBox}
          />
          The league&apos;s strength 0–100 (average reputation of its clubs).
        </span>
      ),
    },
    {
      id: 'contract',
      label: 'Contract',
      active: !!expiring,
      summary: `ends within ${EXPIRY_TEXT[expiring || '12']}${freeAgents ? ', free agents' : ''}`,
      clear: () => setExpiring(''),
      editor: (
        <span className="grid gap-2 text-xs text-muted">
          <Segmented
            label="Contract ends within"
            value={expiring}
            onChange={setExpiring}
            options={[
              ['', 'Any'],
              ['6', '6 months'],
              ['12', '1 year'],
              ['24', '2 years'],
            ]}
          />
          <MenuToggle
            checked={freeAgents}
            onChange={setFreeAgents}
            hint="Players without a club, so without a contract"
          >
            Include free agents
          </MenuToggle>
          {data?.file.meta.gameDate
            ? `Counted from the in-game date, ${isoDate(data.file.meta.gameDate)}.`
            : 'The world file has no in-game date: import the save again.'}
        </span>
      ),
    },
    {
      id: 'targets',
      label: 'Targets',
      active: targets,
      summary: profile ? `${profile.name} targets` : 'rank by a profile',
      clear: () => setTargets(false),
      editor: (
        <span className="grid gap-2 text-xs text-muted">
          <MenuToggle
            checked={targets}
            onChange={setTargets}
            hint="Every figure with a target reaches its line"
          >
            Only players meeting the profile&apos;s targets
          </MenuToggle>
          {!profile
            ? 'Rank by a stat profile first (Rank).'
            : !targetChecks.length
              ? `${profile.name} has no targets: set them in Settings › Stat profiles.`
              : `${targetChecks.length} target${targetChecks.length > 1 ? 's' : ''}: ${targetChecks
                  .map(
                    (t) =>
                      `${METRICS.find((m) => m.key === t.key)?.label ?? t.key} ${t.target === 'elite' ? 'elite' : 'above average'}${t.line ? '' : ' (no line from this source: not checked)'}`,
                  )
                  .join(', ')}. Lines from ${SOURCE_NAMES[benchSource]}.`}
        </span>
      ),
    },
    {
      id: 'better',
      label: 'Better than',
      active: !!better,
      summary: `${betterRow?.[1] ?? 'a player'}: ${
        betterBy === 'score'
          ? 'higher score'
          : `better in ${betterNeed} of ${profile?.metrics.length ?? '–'}`
      }`,
      clear: () => setBetter(0),
      editor: (
        <span className="grid gap-2 text-xs text-muted">
          <label className="grid gap-1">
            Your player
            <select
              value={better || ''}
              onChange={(e) => setBetter(Number(e.target.value) || 0)}
              className={input}
            >
              <option value="">Choose…</option>
              {better && !mySquad.some((p) => p.fm_uid === better) && (
                <option value={better}>{betterRow?.[1] ?? 'Not in this world file'}</option>
              )}
              {mySquad.map((p) => (
                <option key={p.id} value={p.fm_uid!}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {!!better && (
            <>
              <Segmented
                label="Better how"
                value={betterBy}
                onChange={setBetterBy}
                options={[
                  ['score', 'Higher profile score'],
                  ['figures', 'Better in figures'],
                ]}
              />
              {betterBy === 'figures' && (
                <span className="flex items-center gap-2">
                  At least
                  <SearchInput
                    inputMode="numeric"
                    maxLength={2}
                    placeholder={String(profile?.metrics.length ?? '')}
                    {...betterNField}
                    className={`${numBox} w-16`}
                  />
                  of {profile?.metrics.length ?? '–'} figures
                </span>
              )}
              {!profile
                ? 'Rank by a stat profile first (Rank): the comparison uses its figures.'
                : betterBy === 'score' && betterScore === null
                  ? `${betterRow?.[1] ?? 'He'} has no ${profile.name} score this season (not enough minutes, or not in its positions): use “Better in figures”.`
                  : betterBy === 'score'
                    ? `${profile.name} score above ${betterScore}${weigh ? ' (weighed by level)' : ''}.`
                    : `Better than him in at least ${betterNeed} of the ${profile.metrics.length} ${profile.name} figures (lower where lower is better).`}
            </>
          )}
        </span>
      ),
    },
    {
      id: 'minutes',
      label: 'Minutes',
      active: !!minMinutes,
      summary: `${minMinutes}+`,
      clear: () => minMinutesField.onSearch(''),
      editor: (
        <span className="grid gap-1 text-xs text-muted">
          <SearchInput
            inputMode="numeric"
            maxLength={4}
            placeholder="from"
            {...minMinutesField}
            className={`${numBox} w-24`}
          />
          In the season and competitions picked under Stats.
        </span>
      ),
    },
    ...(config.showHidden
      ? [
          {
            id: 'capa',
            label: 'CA / PA',
            active: !!(caMin || paMin || (caThen && caMove)),
            summary: [
              caMin && `CA ${caMin}+`,
              paMin && `PA ${paMin}+`,
              caThen &&
                caMove &&
                `CA ${Number(caMove) > 0 ? '+' : ''}${Number(caMove)} since ${caSinceText}`,
            ]
              .filter(Boolean)
              .join(' · '),
            clear: () => (
              caMinField.onSearch(''),
              paMinField.onSearch(''),
              caMoveField.onSearch('')
            ),
            editor: (
              <span className="grid gap-3">
                <span className="flex items-center gap-2 text-sm text-muted">
                  <SearchInput
                    inputMode="numeric"
                    maxLength={3}
                    placeholder="CA"
                    {...caMinField}
                    className={numBox}
                  />
                  <SearchInput
                    inputMode="numeric"
                    maxLength={3}
                    placeholder="PA"
                    {...paMinField}
                    className={numBox}
                  />
                  <span className="text-xs">at least</span>
                </span>
                {caThen ? (
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                    <SearchInput
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="±"
                      {...caMoveField}
                      className={numBox}
                    />
                    <span className="text-xs">CA change since</span>
                    {caOptions.length > 1 ? (
                      <select
                        aria-label="CA change since"
                        value={caThen.start ? 'start' : String(caThen.season)}
                        onChange={(e) => setCaSince(e.target.value)}
                        className="min-h-10 rounded-lg border border-border bg-surface-2 px-2 text-sm text-text"
                      >
                        {caOptions.map((c) => (
                          <option key={c.value} value={c.value}>
                            {caBaseText(c, seasonText)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs">{caSinceText}</span>
                    )}
                    <span className="w-full text-xs">
                      10: gained at least 10 · −10: lost at least 10
                    </span>
                  </span>
                ) : (
                  <span className="text-xs text-muted">
                    CA change: from your next save import on (each import keeps every player&apos;s
                    CA).
                  </span>
                )}
              </span>
            ),
          },
        ]
      : []),
    ...(traitOptions.length
      ? [
          {
            id: 'traits',
            label: 'Traits',
            active: traits.length > 0,
            summary: traits.map((b) => traitNames(b, config.traitNames)[0]).join(', '),
            clear: () => setTraits([]),
            editor: (
              <CheckList
                inline
                value={traits}
                placeholder="Traits"
                onChange={setTraits}
                options={traitOptions.map((t) => ({ value: t.bit, label: t.name }))}
              />
            ),
            wide: true,
          },
        ]
      : []),
    {
      id: 'include',
      label: 'More',
      active: newgens || women || youth,
      summary: [newgens && 'newgens only', women && "women's clubs", youth && 'youth / reserve']
        .filter(Boolean)
        .join(' · '),
      clear: () => {
        setNewgens(false)
        setWomen(false)
        setYouth(false)
      },
      editor: (
        <span className="grid gap-1">
          <MenuToggle
            checked={newgens}
            onChange={setNewgens}
            hint="Players the game made, by their IDs"
          >
            Newgens only
          </MenuToggle>
          <MenuToggle checked={women} onChange={setWomen}>
            Include players at women&apos;s clubs
          </MenuToggle>
          <MenuToggle
            checked={youth}
            onChange={setYouth}
            hint="Their stats are from youth and reserve games"
          >
            Include youth and reserve team players
          </MenuToggle>
        </span>
      ),
    },
  ]

  const shown = results.slice(0, limit)
  const leagueText = (row: WorldRow) =>
    row[28] != null
      ? leagueName(row[28], data.file.leagues?.[String(row[28])], config.competitions)
      : null
  const leagueCell = (row: WorldRow, level: ReturnType<typeof levelOf>) => (
    <span
      className="inline-flex max-w-56 items-center gap-1.5"
      title={(() => {
        const l = row[28] != null ? data.file.leagues?.[String(row[28])] : undefined
        const how = `${config.leagueLevel.strength}% squad strength (best ${config.leagueLevel.best}), ${100 - config.leagueLevel.strength}% reputation`
        if (level?.from === 'club')
          return `The save gives this club no league: its own level ${level.level} (${how})`
        return `League level ${level?.level ?? '–'} (${how}) · squad strength ${l?.strength ?? '–'} · reputation ${l?.rep != null ? Math.round(l.rep / 100) : '–'}`
      })()}
    >
      <span className="truncate">{leagueText(row) ?? '–'}</span>
      {row[30] === 1 && (
        <span className="shrink-0 rounded bg-pink-500/15 px-1 text-[10px] font-semibold text-pink-300">
          Women
        </span>
      )}
      {(row[31] ?? 0) > 0 && (
        <span className="shrink-0 rounded bg-sky-500/15 px-1 text-[10px] font-semibold text-sky-300">
          Youth/res.
        </span>
      )}
      {level && (
        <span className="shrink-0 tabular-nums">
          {level.from === 'club' ? '≈' : ''}
          {level.level}
        </span>
      )}
    </span>
  )

  return (
    <>
      <PageHeader
        title="World"
        count={
          results.length === data.file.rows.length
            ? results.length.toLocaleString()
            : `${results.length.toLocaleString()} of ${data.file.rows.length.toLocaleString()}`
        }
        info="Attributes are FM's exact values; money in € at FM's rate."
      />

      <section className="mb-4 grid gap-2">
        {/* One slim bar: search, ranking, filters, stats, view, columns, export */}
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            placeholder="Search name, then Enter"
            aria-label="Search name"
            {...nameField}
            onSearch={(v) => (nameField.onSearch(v), setLimit(PAGE))}
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-base sm:w-64 sm:flex-none md:text-sm"
          />
          <MobileOptions id="world" count={role || profile || metric ? 1 : 0}>
            <Popover
              title="Rank by"
              wide
              button={(open, toggle) => (
                <BarButton active={open || !!(role || profile || metric)} onClick={toggle}>
                  {role || profile || metric
                    ? `Rank: ${[role?.name, profile?.name, metric?.label].filter(Boolean).join(' · ')}`
                    : 'Rank by…'}
                </BarButton>
              )}
            >
              <div className="grid gap-3">
                <PickList
                  value={roleId}
                  placeholder="Role"
                  onChange={pickRole}
                  options={config.roles.map((r) => ({
                    value: r.id,
                    label: r.name,
                    group: r.phase === 'ip' ? 'In possession' : 'Out of possession',
                    detail: r.positions.join(', ') || '–',
                  }))}
                />
                <PickList
                  value={profileId}
                  placeholder="Stat profile"
                  onChange={(v) => (setProfileId(v), setSorts([]))}
                  options={[
                    ...(role
                      ? config.statProfiles.filter((p) => profileFitsRole(p, role.name))
                      : []),
                    ...config.statProfiles.filter((p) => !role || !profileFitsRole(p, role.name)),
                  ].map((p) => ({
                    value: p.id,
                    label: p.name,
                    group:
                      role && profileFitsRole(p, role.name)
                        ? `For ${role.name}`
                        : p.kind === 'role'
                          ? 'Roles'
                          : 'Positions',
                  }))}
                />
                <PickList
                  value={statKey}
                  placeholder="Stat"
                  onChange={(v) => (setStatKey(v), setSorts([]))}
                  options={METRICS.map((m) => ({ value: m.key, label: m.label, group: m.group }))}
                />
              </div>
            </Popover>
            <Popover
              title="Stats"
              button={(open, toggle) => (
                <BarButton active={open} onClick={toggle}>
                  Stats{statsSeason !== null ? ` ${seasonText(statsSeason)}` : ''} ·{' '}
                  {STAT_KINDS.find(([k]) => k === statKind)?.[1] ?? statKind}
                </BarButton>
              )}
            >
              <div className="grid gap-3 text-sm">
                <label className="grid gap-1 text-xs text-muted">
                  Season
                  <select
                    value={statsSeason ?? ''}
                    onChange={(e) => setPickedSeason(Number(e.target.value))}
                    className={`${input} w-36`}
                    disabled={!seasons?.length}
                  >
                    {(seasons ?? []).map((y) => (
                      <option key={y} value={y}>
                        {seasonText(y)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs text-muted">
                  Competitions
                  <select
                    value={statKind}
                    onChange={(e) => setStatKind(e.target.value as StatKind)}
                    className={input}
                  >
                    {STAT_KINDS.map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </Popover>
            <Popover
              title="View"
              button={(open, toggle) => (
                <BarButton active={open} onClick={toggle}>
                  View
                </BarButton>
              )}
            >
              <div className="grid gap-1">
                <MenuToggle checked={hideMine} onChange={setHideMine}>
                  Hide my club
                </MenuToggle>
                <MenuToggle
                  checked={weigh}
                  onChange={setWeigh}
                  hint="Scores and stats count for less in weaker leagues"
                >
                  Weigh by level
                </MenuToggle>
              </div>
            </Popover>
            <Popover
              title="Columns"
              wide
              align="right"
              button={(open, toggle) => (
                <BarButton active={open} onClick={toggle}>
                  Columns{shownCols.length ? ` (${shownCols.length})` : ''}
                </BarButton>
              )}
            >
              <div className="grid gap-3">
                <CheckList
                  inline
                  value={shownCols}
                  placeholder="Columns"
                  onChange={setShownCols}
                  options={columnOptions}
                />
                {rankRole && (
                  <MenuToggle checked={roleCols} onChange={setRoleCols}>
                    {rankRole.name} key and preferred attributes as columns
                  </MenuToggle>
                )}
                {profile && (
                  <MenuToggle checked={autoCols} onChange={setAutoCols}>
                    {profile.name} figures as columns
                  </MenuToggle>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted">Stat cells</span>
                  <Segmented
                    label="Stat cells"
                    value={cells}
                    onChange={setCells}
                    options={[
                      ['value', 'Values'],
                      ['pct', 'Percentiles'],
                    ]}
                  />
                </div>
                <ColumnSets cols={cols} onApply={setCols} />
              </div>
            </Popover>
            <span className="ml-auto">
              <BarButton
                caret={false}
                onClick={() => void exportCsv()}
                title="Every player matching the filters, in this order, with every stat of the season and competitions picked under Stats"
                icon={<Download className="size-4" aria-hidden />}
              >
                {exporting ? 'Exporting…' : 'Export CSV'}
              </BarButton>
            </span>
            {/* Phones: cards or table */}
            <div
              className="flex w-fit rounded-lg border border-border p-0.5 md:hidden"
              role="group"
              aria-label="Layout"
            >
              {(
                [
                  ['cards', 'Cards'],
                  ['table', 'Table'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={layout === v}
                  onClick={() => setLayout(v)}
                  className={clsx(
                    'min-h-10 rounded-md px-3 text-sm',
                    layout === v ? 'bg-surface-2 text-text' : 'text-muted',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </MobileOptions>
        </div>

        <FilterChips filters={filterDefs} count={`${results.length.toLocaleString()} players`} />

        {wantStats && statsSeason !== null && statsLoading && (
          <p className="text-xs text-muted">Opening the season stats…</p>
        )}
        {!women && (data?.file.meta.reader ?? 0) < 26 && (
          <p className="text-xs text-amber-300">
            Import your save again to tell women’s clubs apart.
          </p>
        )}
      </section>

      <ul
        className={clsx(
          'grid grid-cols-[minmax(0,1fr)] gap-2 md:hidden',
          layout === 'table' && 'hidden',
        )}
      >
        {shown.map(({ row, score, stat, prof, like: sim }) => (
          <li key={row[0]}>
            <PlayerCard
              to={`/world/${row[0]}`}
              faceId={row[0]}
              name={row[1]}
              right={
                <>
                  {score !== null && (
                    <span className="font-semibold tabular-nums" title={role?.name}>
                      {score}
                    </span>
                  )}
                  {prof !== null && (
                    <span
                      className={clsx('font-semibold tabular-nums', scoreTextColor(prof))}
                      title={profile?.name}
                    >
                      {prof}
                    </span>
                  )}
                  {metric && (
                    <span className="font-semibold tabular-nums" title={metric.label}>
                      {formatMetric(metric.key, stat)}
                    </span>
                  )}
                  <span className="text-muted">{row[2]}</span>
                </>
              }
              meta={
                <>
                  <PositionPills text={row[7]} />
                  <span className="inline-flex items-center gap-1">
                    <Flag nation={row[3]} />
                    {row[3]}
                  </span>
                  <span className="min-w-0 truncate">
                    {[row[5] ?? 'Free agent', leagueText(row)].filter(Boolean).join(' · ')}
                  </span>
                </>
              }
              figures={[
                ...(sim !== null
                  ? [
                      {
                        label: 'Similar',
                        value: (
                          <span className={clsx('font-semibold', scoreTextColor(sim))}>{sim}</span>
                        ),
                      },
                    ]
                  : []),
                { label: 'Value', value: eur(row[11]) },
                ...(config.showHidden && row[9]
                  ? [{ label: 'CA/PA', value: `${row[9]}/${row[10]}` }]
                  : []),
                ...(caThen && caDiff(row) !== null
                  ? [
                      {
                        label: `CA since ${caThen.start ? 'start' : 'end'} ${seasonText(caThen.season)}`,
                        value: <CaChange diff={caDiff(row)!} />,
                      },
                    ]
                  : []),
                ...shownCols.slice(0, 10).map((c) => {
                  const v = extraValue(row, c)
                  const isStat = c.startsWith('s:')
                  const pct = isStat && v !== null && pctOf ? pctOf(c, v) : null
                  return {
                    label: colLabel(c),
                    value:
                      v === null
                        ? '–'
                        : isStat
                          ? cells === 'pct' && pct !== null
                            ? pct
                            : formatMetric(c.slice(2), v)
                          : v,
                    className: clsx(
                      c.startsWith('a:') && v !== null && attrColor(v),
                      pct !== null && scoreTextColor(pct),
                    ),
                    title: isStat && v !== null ? formatMetric(c.slice(2), v) : undefined,
                  }
                }),
              ]}
            />
          </li>
        ))}
      </ul>

      {/* Tablet / desktop */}
      <div
        className={clsx(
          'overflow-x-auto rounded-xl border border-border md:block',
          layout === 'table' ? 'block' : 'hidden',
        )}
      >
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-[2] bg-surface-2 text-left text-xs tracking-wide text-muted">
            <tr>
              <SortTh
                label={'Player'}
                icon={sortIcon('name')}
                onClick={(shift) => toggleSort('name', shift)}
                className="sticky left-0 z-[1] bg-surface-2 px-2 shadow-[inset_-1px_0_0_var(--color-border)] md:px-4"
              />
              {!!like && (
                <SortTh
                  label={'Similar'}
                  icon={sortIcon('like')}
                  onClick={(shift) => toggleSort('like', shift)}
                />
              )}
              {profile && (
                <SortTh
                  label={profile.name}
                  icon={sortIcon('profile')}
                  onClick={(shift) => toggleSort('profile', shift)}
                />
              )}
              {metric && (
                <SortTh
                  label={metric.label}
                  icon={sortIcon('stat')}
                  onClick={(shift) => toggleSort('stat', shift)}
                />
              )}
              {role && (
                <SortTh
                  label={role.name}
                  icon={sortIcon('role')}
                  onClick={(shift) => toggleSort('role', shift)}
                />
              )}
              <SortTh
                label={'Age'}
                icon={sortIcon('age')}
                onClick={(shift) => toggleSort('age', shift)}
              />
              <th className="px-3 uppercase">Position</th>
              <th className="px-3 uppercase">Nation</th>
              <th className="px-3 uppercase">Club</th>
              <SortTh
                label={'League'}
                icon={sortIcon('level')}
                onClick={(shift) => toggleSort('level', shift)}
              />
              {config.showHidden && (
                <SortTh
                  label={'CA'}
                  icon={sortIcon('ca')}
                  onClick={(shift) => toggleSort('ca', shift)}
                />
              )}
              {caThen && (
                <SortTh
                  label={'CA ±'}
                  icon={sortIcon('cad')}
                  onClick={(shift) => toggleSort('cad', shift)}
                />
              )}
              {config.showHidden && (
                <SortTh
                  label={'PA'}
                  icon={sortIcon('pa')}
                  onClick={(shift) => toggleSort('pa', shift)}
                />
              )}
              <SortTh
                label={'Value'}
                icon={sortIcon('value')}
                onClick={(shift) => toggleSort('value', shift)}
              />
              {shownCols.map((c) => (
                <SortTh
                  key={c}
                  label={colLabel(c)}
                  icon={sortIcon(c as SortCol)}
                  onClick={(shift) => toggleSort(c as SortCol, shift)}
                />
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-surface tabular-nums">
            {shown.map(({ row, score, stat, level, prof, like: sim }) => (
              <tr
                key={row[0]}
                onClick={(e) =>
                  !(e.target as HTMLElement).closest('a,button') && setPreview(row[0])
                }
                className={clsx(
                  'group cursor-pointer hover:bg-surface-2',
                  preview === row[0] && 'bg-surface-2',
                )}
              >
                <td className="sticky left-0 z-[1] bg-surface px-2 py-2 whitespace-nowrap shadow-[inset_-1px_0_0_var(--color-border)] group-hover:bg-surface-2 md:px-4">
                  <span className="inline-flex items-center gap-1">
                    <Link
                      to={`/world/${row[0]}`}
                      className="inline-flex items-center gap-2 font-medium hover:text-accent"
                    >
                      <Face id={row[0]} className="size-6 shrink-0" />
                      {/* Phones: a short name column, so the figures beside it can be seen */}
                      <span className="max-w-[7.5rem] truncate md:max-w-none">{row[1]}</span>
                    </Link>
                    <span className="hidden md:contents">
                      <CopyName name={row[1]} />
                    </span>
                  </span>
                </td>
                {!!like && (
                  <td className="px-3 py-2">
                    {sim === null ? (
                      <span className="text-muted">–</span>
                    ) : (
                      <span className={clsx('font-semibold', scoreTextColor(sim))}>{sim}</span>
                    )}
                  </td>
                )}
                {profile && (
                  <td className="px-3 py-2">
                    {prof === null ? (
                      <span className="text-muted">–</span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-block h-1.5 w-12 overflow-hidden rounded-full bg-surface-2">
                          <span
                            className={clsx('block h-full rounded-full', scoreColor(prof))}
                            style={{ width: `${prof}%` }}
                          />
                        </span>
                        <span className={clsx('font-semibold', scoreTextColor(prof))}>{prof}</span>
                      </span>
                    )}
                  </td>
                )}
                {metric && (
                  <td className="px-3 py-2 font-semibold">{formatMetric(metric.key, stat)}</td>
                )}
                {role && (
                  <td className="px-3 py-2">
                    {score === null ? (
                      <span className="text-muted">–</span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-block h-1.5 w-12 overflow-hidden rounded-full bg-surface-2">
                          <span
                            className={clsx('block h-full rounded-full', scoreColor(score))}
                            style={{ width: `${score}%` }}
                          />
                        </span>
                        <span className={clsx('font-semibold', scoreTextColor(score))}>
                          {score}
                        </span>
                      </span>
                    )}
                  </td>
                )}
                <td className="px-3 py-2">{row[2] ?? '–'}</td>
                <td className="px-3 py-2">
                  <PositionPills text={row[7]} className="flex-nowrap" />
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Flag nation={row[3]} />
                    {row[3] ?? '–'}
                  </span>
                </td>
                <td className="max-w-56 truncate px-3 py-2 text-muted" title={row[6] ?? undefined}>
                  <span className="inline-flex items-center gap-1.5">
                    <ClubCrest id={row[23]} />
                    {row[5] ?? 'Free agent'}
                  </span>
                </td>
                <td className="max-w-56 px-3 py-2 whitespace-nowrap text-muted">
                  {leagueCell(row, level)}
                </td>
                {config.showHidden && <td className="px-3 py-2">{row[9] ?? '–'}</td>}
                {caThen && (
                  <td className="px-3 py-2">
                    {caDiff(row) === null ? '–' : <CaChange diff={caDiff(row)!} />}
                  </td>
                )}
                {config.showHidden && <td className="px-3 py-2">{row[10] ?? '–'}</td>}
                <td className="px-3 py-2 whitespace-nowrap">{eur(row[11])}</td>
                {shownCols.map((c) => {
                  const v = extraValue(row, c)
                  const stat = c.startsWith('s:')
                  const pct = stat && v !== null && pctOf ? pctOf(c, v) : null
                  return (
                    <td
                      key={c}
                      title={
                        stat && v !== null
                          ? `${formatMetric(c.slice(2), v)}${pct !== null ? ` · ${pct}th percentile of the players listed` : ''}`
                          : undefined
                      }
                      className={clsx(
                        'px-3 py-2 text-center',
                        c.startsWith('a:') && v !== null && attrColor(v),
                        pct !== null && clsx('font-semibold', scoreTextColor(pct)),
                      )}
                    >
                      {v === null
                        ? '–'
                        : stat
                          ? cells === 'pct' && pct !== null
                            ? pct
                            : formatMetric(c.slice(2), v)
                          : v}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {results.length > limit && (
        <button
          type="button"
          onClick={() => setLimit(limit + PAGE)}
          className="mt-3 min-h-11 w-full rounded-lg border border-border text-sm font-semibold hover:bg-surface-2"
        >
          Show more ({(results.length - limit).toLocaleString()} left)
        </button>
      )}
      {preview !== null &&
        (() => {
          const row = data.file.rows.find((r) => r[0] === preview)
          return row ? (
            <PlayerPreview
              row={row}
              file={data.file}
              stats={stats}
              reg={reg}
              seasonLabel={statsSeason !== null ? seasonText(statsSeason) : null}
              profileId={filters.profileId || null}
              leagueText={leagueText(row)}
              onClose={() => setPreview(null)}
              onFindBetter={(id) => {
                setProfileId(id)
                setBetter(row[0])
                setSorts([])
                setPreview(null)
              }}
            />
          ) : null
        })()}
    </>
  )
}

function SortTh({
  label,
  icon,
  onClick,
  className,
}: {
  label: string
  icon: { Icon: typeof ChevronUp; order: number | null } | null
  /** Shift held (Shift+click adds the column as the next sort). */
  onClick: (shift: boolean) => void
  className?: string
}) {
  return (
    <th className={clsx('px-3', className)}>
      <button
        type="button"
        onClick={(e) => onClick(e.shiftKey)}
        title="Click to sort; Shift+click or double tap to sort by it next"
        className={clsx(
          'inline-flex min-h-10 touch-manipulation items-center gap-0.5 uppercase select-none',
          icon && 'text-text',
        )}
      >
        {label}
        {icon && <icon.Icon className="size-3.5" aria-hidden />}
        {icon?.order && <span className="text-[10px] tabular-nums">{icon.order}</span>}
      </button>
    </th>
  )
}

type SortKey = { col: SortCol; asc: boolean }

/** Without a sort picked: the profile, stat or role ranked, else value. */
function defaultSort(profile: unknown, metric: unknown, role: unknown, like = 0): SortKey {
  const col: SortCol = like
    ? 'like'
    : profile
      ? 'profile'
      : metric
        ? 'stat'
        : role
          ? 'role'
          : 'value'
  return { col, asc: false }
}

const nameParts = (r: WorldRow): NameParts => ({ name: r[1], lastName: r[18], commonName: r[19] })
